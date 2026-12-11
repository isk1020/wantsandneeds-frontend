import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import categoryIllustrations from './assets/category-illustrations.webp';
import wordmark from './assets/wantsandneeds-wordmark.svg';

const yen = new Intl.NumberFormat('ja-JP');
const money = (value) => yen.format(value) + '円';
const sources = { sample: 'サンプル出品価格', listing: '登録された出品価格' };

function parseYen(text) {
  const normalized = String(text).normalize('NFKC').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized)) return null;
  const value = Number(normalized.replaceAll(',', ''));
  return Number.isSafeInteger(value) && value >= 1 && value <= 100000000 ? value : null;
}

function apiUrl(path) {
  const apiPath = '/api/' + path;
  return __WAN_API_ORIGIN__
    ? __WAN_API_ORIGIN__ + apiPath
    : '/api/cloud-run?path=' + encodeURIComponent(apiPath);
}

async function request(path, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const options = { headers, method: body === undefined ? 'GET' : 'POST' };
  if (body !== undefined) options.body = JSON.stringify(body);
  const response = await fetch(apiUrl(path), options);
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || '通信に失敗しました。');
    error.status = response.status;
    throw error;
  }
  return data;
}

function Yens({ id, label, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="amount-input">
        <input id={id} type="text" inputMode="numeric" required {...props} />
        <span aria-hidden="true">円</span>
      </div>
    </div>
  );
}

function Select({ id, label, values, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select id={id} {...props}>
          <option value="">選択なし</option>
          {values.map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>
    </div>
  );
}

const illustrationPanels = {
  エレキベース: 'bass',
  ヘッドホン: 'headphones',
  キーボード: 'keyboard',
};

function BandExample({ example, id }) {
  const used = example.condition.startsWith('中古') || example.condition.includes('傷あり');
  const showBrand = example.brand !== 'その他'
    && !example.name.normalize('NFKC').toLowerCase().includes(example.brand.normalize('NFKC').toLowerCase());
  return (
    <span className="band-example" id={id}>
      <span className="band-example-meta">
        <span>{example.origin === 'sample' ? '参考例（サンプル）' : '参考例'}</span>
        <strong>{money(example.price)}</strong>
      </span>
      <span className="band-example-name">{example.name}</span>
      {showBrand && <span className="band-example-brand">{example.brand}</span>}
      <span className="band-example-status">
        <span className={'band-chip' + (used ? ' band-chip--condition' : '')}>{example.condition}</span>
        <span className="band-chip">{example.operation}</span>
      </span>
    </span>
  );
}

function PriceBands({ category, bands, budget, onPick }) {
  const panel = illustrationPanels[category];
  const selected = parseYen(budget);
  return (
    <fieldset className="field">
      <legend>価格帯</legend>
      <div className="bands">
        {bands.map((band) => {
          const price = `${yen.format(band.lower)}〜${money(band.upper)}`;
          const priceId = `band-price-${band.lower}`;
          const detailsId = `band-details-${band.lower}`;
          return (
            <button className={'band' + (panel ? ' band--illustrated' : '')} type="button"
              key={band.lower} aria-labelledby={priceId} aria-describedby={detailsId}
              aria-pressed={selected === band.upper} onClick={() => onPick(band.upper)}>
              {panel && (
                <span className="band-art">
                  <span className="band-art-image">
                    <img className={`band-sprite band-sprite--${panel}`} src={categoryIllustrations}
                      alt={`${category}の参考イラスト`} />
                  </span>
                  <span className="band-art-label">イラスト</span>
                </span>
              )}
              <span className="band-content">
                <span id={priceId} className="band-price">{price}</span>
                <BandExample id={detailsId} example={band.example} />
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const conditionModes = [
  { key: 'required', label: '必須条件' },
  { key: 'preferred', label: '任意条件' },
];

function Conditions({ fields, selected, onChange }) {
  return conditionModes.map(({ key: mode, label: title }) => (
    <fieldset className="field condition-section" key={mode}>
      <legend>{title}</legend>
      {fields.filter(({ values }) => values.length > 0).map(({ key, label, values }) => (
        <div className="condition-group" key={key} role="group" aria-labelledby={`condition-${mode}-${key}`}>
          <span className="condition-label" id={`condition-${mode}-${key}`}>{label}</span>
          <div className="condition-options">
            {values.map((value) => (
              <label className="condition-option" key={value}>
                <input type="checkbox" checked={selected[mode]?.[key]?.includes(value) ?? false}
                  onChange={(event) => onChange(mode, key, value, event.target.checked)} />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  ));
}

function PurchaseAction({ item, session, onLogin, onSold }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function purchase() {
    setBusy(true);
    setError('');
    try {
      await request(`listings/${encodeURIComponent(item.id)}/purchase`, {}, session.token);
      onSold(item.id);
    } catch (problem) {
      if (problem.status === 409) onSold(item.id);
      else setError(problem.message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  if (item.status === 'sold') return <p className="sale-note" role="status">売却済み</p>;
  if (!item.seller_id) return null;
  if (session?.account.id === item.seller_id) return <p className="sale-note">自分の出品</p>;

  return (
    <div className="sale-actions">
      {confirming && session ? (
        <>
          <p>{money(item.price)}で購入しますか？（決済なし）</p>
          <button type="button" className="list-button" onClick={purchase} disabled={busy}>購入を確定</button>
          <button type="button" className="list-button" onClick={() => setConfirming(false)} disabled={busy}>キャンセル</button>
        </>
      ) : (
        <button type="button" className="list-button" onClick={() => session ? setConfirming(true) : onLogin()}>購入する</button>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}

function SimilarProducts({ item }) {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (item.status === 'sold') return null;

  async function loadSimilar() {
    if (items !== null) {
      setItems(null);
      return;
    }
    setBusy(true);
    setError('');
    try {
      setItems((await request(`listings/${encodeURIComponent(item.id)}/similar`)).items);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="similar-products">
      <button type="button" className="list-button" onClick={loadSimilar} disabled={busy}
        aria-expanded={items !== null}>{items === null ? '類似商品を見る' : '類似商品を閉じる'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {items?.length === 0 && <p role="status">類似商品はありません。</p>}
      {items?.length > 0 && (
        <ul className="similar-list">
          {items.map((entry) => <li key={entry.id}>{entry.name} · {money(entry.price)}{entry.origin === 'sample' && '（参考例）'}</li>)}
        </ul>
      )}
    </div>
  );
}

function Results({ items, session, onLogin, onSold, onReviewConditions }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [items]);

  return (
    <section className="results" aria-labelledby="results-heading">
      <header className="section-heading">
        <h2 id="results-heading" tabIndex="-1" ref={heading}>検索結果</h2>
        <p className="result-count">{items.length}件</p>
      </header>
      {items.length === 0 ? (
        <div className="empty"><h3>条件に合う商品はありません</h3><button type="button" className="list-button" onClick={onReviewConditions}>条件を見直す</button>
        </div>
      ) : (
        <ul className="product-list">
          {items.map((item) => (
            <li className="product-card" key={item.id} data-product-id={item.id}>
              <div className="product-heading">
                <h3>{item.name}</h3>
                <p className="price">{money(item.price)}</p>
              </div>
              {item.has_photo && <img className="listing-photo" src={apiUrl(`listings/${encodeURIComponent(item.id)}/photo`)}
                alt={item.name + 'の出品写真'} loading="lazy" />}
              <p className="attributes">{sources[item.origin]} · {Object.values(item.attributes).join(' · ')}</p>
              {item.description && <p className="description">{item.description}</p>}
              {item.checks?.length > 0 && <dl className="listing-checks">
                {item.checks.map(({ label, answer }) => <div key={label}><dt>{label}</dt><dd>{answer}</dd></div>)}
              </dl>}
              <p className="reason"><strong>推薦理由</strong> {item.reason}</p>
              {item.preferredMatches.length > 0 && <p className="difference">任意条件に一致 · {item.preferredMatches.join('、')}</p>}
              {item.differences.length > 0 && (
                <p className="difference"><strong>希望との違い</strong> {item.differences.map(({ label, desired, actual }) =>
                  `${label}は${actual}（希望：${desired}）`).join('、')}</p>
              )}
              <PurchaseAction item={item} session={session} onLogin={onLogin} onSold={onSold} />
              <SimilarProducts item={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SearchView({ session, onLogin }) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);
  const categoryInput = useRef(null);
  const [budget, setBudget] = useState('');
  const [selected, setSelected] = useState({});
  const [questionStatus, setQuestionStatus] = useState('');
  const [generated, setGenerated] = useState([]);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadSuggestions(category) {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({ query });
      if (category !== undefined) params.set('category', category);
      const next = await request('suggestions?' + params);
      const allowed = new Map(next.fields.map(({ key, values }) => [key, new Set(values)]));
      setSelected((previous) => Object.fromEntries(Object.entries(previous).map(([mode, choices]) => [
        mode, Object.fromEntries(Object.entries(choices).map(([key, values]) => [
          key, values.filter((value) => allowed.get(key)?.has(value)),
        ]).filter(([, values]) => values.length)),
      ])));
      setDraft(next);
      setResults(null);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function suggestSearchQuestions() {
    setBusy(true);
    setGenerated([]);
    setQuestionStatus('');
    try {
      const data = await request('listings/questions', { name: query.trim(), includeCategory: true }, session.token);
      const questions = Array.isArray(data.questions) ? data.questions : [];
      setGenerated(questions);
      if (!questions.length) setQuestionStatus('Geminiの追加候補はありません。');
    } catch {
      setQuestionStatus('Geminiに接続できません。画面の条件で続けられます。');
    } finally {
      setBusy(false);
    }
  }

  function editQuery() {
    setGenerated([]);
    setQuestionStatus('');
    setDraft(null);
    setBudget('');
    setSelected({});
    setResults(null);
    setError('');
  }

  function changeCondition(mode, key, value, checked) {
    setSelected((previous) => {
      const choices = { ...previous[mode] };
      const values = choices[key] ?? [];
      const updated = checked ? [...values, value] : values.filter((entry) => entry !== value);
      if (updated.length) choices[key] = updated;
      else delete choices[key];
      return { ...previous, [mode]: choices };
    });
  }

  async function submit(event) {
    event.preventDefault();
    const amount = parseYen(budget);
    if (amount === null) {
      setError('上限は1〜100,000,000円の整数で入力してください。');
      return;
    }
    setBusy(true);
    setError('');
    setResults(null);
    try {
      setResults((await request('search', { query, category: draft.categoryKey ?? null, budget: amount, conditions: selected })).items);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  if (draft === null) {
    return (
      <section className="buy-start">
        <h1>買う</h1>
        <form className="search-form" onSubmit={(event) => { event.preventDefault(); loadSuggestions(); }}>
          <div className="field">
            <label htmlFor="product">商品名</label>
            <input id="product" type="text" value={query} placeholder="例：ワイヤレスヘッドホン"
              maxLength={100} required disabled={busy} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="search-button" disabled={busy}>価格帯・条件を見る</button>
        </form>
      </section>
    );
  }

  const bands = draft.bands ?? [];

  return (
    <>
      <div className="page-heading buy-heading">
        <h1>{query}</h1>
        <button className="list-button" type="button" onClick={editQuery} disabled={busy}>商品名を変更</button>
      </div>
      <div className="buy-layout">
        <form className="search-form" onSubmit={submit}>
          <div className="budget-field">
            <Yens id="budget" label="予算" placeholder="上限を入力" value={budget}
              onChange={(event) => setBudget(event.target.value)} />
            {bands.length > 0
              ? <p className="budget-reference">参考価格帯 {bands.map(({ lower, upper }) =>
                money(lower) + '〜' + money(upper)).join('／')}</p>
              : <p className="budget-reference no-reference">※参考価格データがありません。</p>}
          </div>
          <div className="field">
            <label htmlFor="search-category">検索カテゴリ</label>
            <div className="select-wrap">
              <select id="search-category" ref={categoryInput} value={draft.categoryKey ?? ''} disabled={busy}
                onChange={(event) => loadSuggestions(event.target.value)}>
                <option value="">すべてのカテゴリ</option>
                {draft.categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            {draft.categoryHint && (
              <button type="button" className="list-button" disabled={busy}
                onClick={() => loadSuggestions(draft.categoryHint.key)}>
                学習モデルの候補：{draft.categoryHint.label}で絞る
              </button>
            )}
          </div>
          <Conditions fields={draft.fields} selected={selected} onChange={changeCondition} />
          {session && <button type="button" className="list-button gemini-button" disabled={busy} onClick={suggestSearchQuestions}>
            Geminiで条件候補を追加
          </button>}
          {questionStatus && <small role="status">{questionStatus}</small>}
          {generated.length > 0 && <ul aria-label="Geminiの候補" className="suggested-topics">
            {generated.map((label, index) => <li key={index}>{label}</li>)}
          </ul>}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="search-button buy-submit" disabled={busy}>条件に合う商品を探す</button>
        </form>
        {results && (
          <div className="buy-output">
            {bands.length > 0 && <section className="search-form result-bands" aria-label="価格帯">
              <PriceBands category={draft.category} bands={bands} budget={budget} onPick={(amount) => setBudget(String(amount))} />
            </section>}
            <Results items={results} session={session} onLogin={onLogin}
              onReviewConditions={() => categoryInput.current?.focus()}
              onSold={(id) => setResults((items) => items?.map((item) => item.id === id ? { ...item, status: 'sold' } : item) ?? null)} />
          </div>
        )}
      </div>
    </>
  );
}

const invalidListingPrice = '出品価格は1〜100,000,000円の整数で入力してください。';

function ListingPrice({ text, setText }) {
  const [limit, setLimit] = useState(30000);
  const amount = parseYen(text);
  const expanded = Math.ceil((amount ?? 0) / 10000) * 10000;
  const maximum = Math.min(100000000, Math.max(limit, expanded));
  const sliderValue = amount ?? 5000;

  function changePrice(next) {
    const parsed = parseYen(next);
    if (parsed !== null) setLimit(Math.max(30000, Math.ceil(parsed / 10000) * 10000));
    setText(next);
  }

  return (
    <section className="listing-price" aria-labelledby="listing-price-heading">
      <h3 id="listing-price-heading">価格設定</h3>
      <Yens id="listing-price" label="出品価格" name="price" value={text}
        onChange={(event) => changePrice(event.target.value)} />
      <input className="listing-price-slider" type="range" aria-label="価格スライダー"
        min="1" max={maximum} step="1" value={sliderValue}
        aria-valuetext={money(sliderValue)}
        onChange={(event) => setText(event.target.value)}
        onPointerUp={(event) => { if (amount === null) setText(event.currentTarget.value); }} />
      <div className="listing-price-limits" aria-hidden="true"><span>1円</span><span>{money(maximum)}</span></div>
    </section>
  );
}

function ListingView({ session, onLogin }) {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [priceText, setPriceText] = useState('');
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [questions, setQuestions] = useState(null);
  const [loading, setLoading] = useState(false);
  const photoInput = useRef(null);

  useEffect(() => {
    if (!photo) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    request('categories').then(setCategories).catch((problem) => setError(problem.message));
  }, []);

  const categoryInfo = categories.find((entry) => entry.key === category);
  const fields = categoryInfo?.fields ?? [];

  function listingFrom(form) {
    const values = new FormData(form);
    const price = parseYen(values.get('price'));
    if (price === null) {
      setError(invalidListingPrice);
      return null;
    }
    const attributes = Object.fromEntries(fields.map(({ key }) => [key, values.get(key)]));
    attributes.brand = values.get('brand');
    const checks = Object.fromEntries(questions
      .map((label, index) => [label, values.get(`check-${index}`)?.trim()])
      .filter(([, answer]) => answer));
    return { category, name: name.trim(), description: values.get('description'), price, attributes, checks };
  }

  function selectPhoto(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    setPhotoError('');
    if (file && (!/\.(jpe?g|png|webp)$/i.test(file.name) || file.size > 2 * 1024 * 1024 || file.size === 0)) {
      setPhotoError('2 MB以内のJPEG・PNG・WebPを選んでください（HEICは未対応）。');
      setPhoto(null);
      input.value = '';
      return;
    }
    setPhoto(file ?? null);
  }

  function clearPhoto() {
    photoInput.current.value = '';
    setPhoto(null);
    setPhotoError('');
  }

  async function suggest(event) {
    event.preventDefault();
    if (!name.trim() || photoError) return;
    if (!session) { onLogin(); return; }
    setLoading(true);
    setError('');
    try {
      const data = await request('listings/questions', { name: name.trim(), includeCategory: true }, session.token);
      setCategory(data.category ?? '');
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch {
      setQuestions([]);
      setError('AIの候補を取得できませんでした。手入力で続けられます。');
    } finally {
      setLoading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!session) { onLogin(); return; }
    const listing = listingFrom(event.currentTarget);
    if (!listing) return;
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      if (photo) {
        const { result } = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader);
          reader.onerror = () => reject(new Error('写真を読み込めませんでした。'));
          reader.readAsDataURL(photo);
        });
        listing.photo = result.split(',')[1];
      }
      await request('listings', listing, session.token);
      setSaved(true);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  function listingAction(position) {
    return <div className={`sell-action sell-action--${position}`}>
      {!saved && <button type="submit" className="search-button" disabled={!categoryInfo || busy}>出品を登録</button>}
    </div>;
  }

  return (
    <>
      <h1>売る</h1>
      <form className="search-form sell-start" hidden={questions !== null} onSubmit={suggest}>
        <div className="field">
          <div className="photo-stage">
            {preview && <img className="listing-photo" src={preview} alt="選択した商品写真" />}
            <label htmlFor="listing-photo">写真（任意）</label>
            <input id="listing-photo" ref={photoInput} type="file" accept=".jpg,.jpeg,.png,.webp" disabled={loading} onChange={selectPhoto} />
            {preview && <button type="button" className="list-button" disabled={loading} onClick={clearPhoto}>写真を外す</button>}
          </div>
          {photoError && <>
            <p className="error" role="alert">{photoError}</p>
            <button type="button" className="list-button" onClick={clearPhoto}>写真なしで続ける</button>
          </>}
        </div>
        <div className="field">
          <label htmlFor="listing-name">商品名</label>
          <input id="listing-name" value={name} maxLength={100} required disabled={loading}
            onChange={(event) => setName(event.target.value)} />
        </div>
        <button type="submit" className="search-button" disabled={loading || !name.trim() || !!photoError}>
          {loading ? '候補を取得中' : 'AIでカテゴリ・確認項目を提案'}
        </button>
        <button type="button" className="list-button" disabled={loading || !name.trim() || !!photoError}
          onClick={() => { setCategory(''); setQuestions([]); setError(''); }}>手入力で続ける</button>
      </form>
      {questions !== null && <form className="sell-layout" onSubmit={submit}>
        <div className="sell-left">
        <section className="search-form sell-preview" aria-label="出品内容">
          <div className="photo-stage">
            {preview ? <img className="listing-photo" src={preview} alt="選択した商品写真" /> : <p>写真なし</p>}
          </div>
          <h2>{name}</h2>
          {!saved && <button type="button" className="list-button" disabled={busy} onClick={() => {
            setCategory('');
            setBrand('');
            setQuestions(null);
            setError('');
          }}>商品名・写真を変更</button>}
        </section>
        {listingAction('desktop')}
        </div>
        <section className="search-form sell-info" aria-labelledby="sell-information">
          <h2 id="sell-information">商品の情報</h2>
          {error && <p role="alert" className="error">{error}</p>}
        <div className="field">
          <label htmlFor="category">カテゴリ</label>
          <div className="select-wrap">
            <select id="category" value={category} required disabled={busy || saved}
              onChange={(event) => { setCategory(event.target.value); setBrand(''); }}>
              <option value="">選択してください</option>
              {categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        {categoryInfo && (
          <fieldset className="field listing-fields" key={category} disabled={busy || saved}>
            <div className="field">
              <label htmlFor="brand">{categoryInfo.brandRequired ? 'ブランド' : 'ブランド（任意）'}</label>
              <input id="brand" name="brand" type="text" maxLength={40} placeholder={categoryInfo.brandRequired ? '不明の場合は「不明」' : undefined}
                value={brand} onChange={(event) => setBrand(event.target.value)} required={categoryInfo.brandRequired} />
            </div>
            {fields.map(({ key, label, values, required }) => (
              <Select key={key} id={'listing-' + key} label={label} values={values} name={key} required={required} />
            ))}
            {questions.length > 0 && <fieldset className="field listing-fields">
              <legend>AIが提案した確認項目（任意）</legend>
              {questions.map((label, index) => (
                <div key={label} className="field">
                  <label htmlFor={`check-${index}`}>{label}</label>
                  <input id={`check-${index}`} name={`check-${index}`} type="text" maxLength={100} />
                </div>
              ))}
            </fieldset>}
            <div className="field">
              <label htmlFor="description">商品説明（任意）</label>
              <textarea id="description" name="description" maxLength={600} rows={3} />
            </div>
          </fieldset>
        )}
        </section>
        {categoryInfo && <fieldset className="field sell-price" disabled={busy || saved}>
          <ListingPrice text={priceText} setText={(value) => {
            setPriceText(value);
            if (error === invalidListingPrice && parseYen(value) !== null) setError('');
          }} />
        </fieldset>}
        {listingAction('mobile')}
        {saved && (
          <div className="page-heading sell-saved">
            <p role="status">出品を登録しました。</p>
            <button className="list-button" type="button" onClick={() => {
              setName('');
              clearPhoto();
              setCategory('');
              setBrand('');
                setPriceText('');
              setQuestions(null);
              setSaved(false);
            }}>続けて出品</button>
          </div>
        )}
      </form>}
    </>
  );
}

function AuthView({ onLogin }) {
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registered, setRegistered] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const credentials = { email, password };
      if (registering) {
        await request('auth/register', credentials);
        setRegistered(true);
        setRegistering(false);
        setPassword('');
      } else {
        onLogin(await request('auth/login', credentials));
      }
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{registering ? 'アカウント登録' : 'ログイン'}</h1>
      <form className="search-form auth-panel" onSubmit={submit}>
        {registered && <p role="status">登録しました。ログインしてください。</p>}
        <div className="field">
          <label htmlFor="auth-email">メールアドレス</label>
          <input id="auth-email" className="account-input" type="email" autoComplete="username" maxLength={254}
            value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="auth-password">パスワード{registering && '（12文字以上）'}</label>
          <input id="auth-password" className="account-input" type="password"
            autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 12 : 1}
            maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="search-button" disabled={busy}>{registering ? '登録する' : 'ログイン'}</button>
        <button type="button" className="list-button" disabled={busy}
          onClick={() => { setRegistering(!registering); setRegistered(false); setError(''); setPassword(''); }}>
          {registering ? 'ログインに戻る' : '新規登録'}
        </button>
      </form>
    </>
  );
}

function HomeView({ onBuy, onSell }) {
  return (
    <div className="home-actions" aria-label="WantsAndNeeds">
      <div className="home-action">
        <button className="home-card" type="button" onClick={onBuy}>買う</button>
        <p>商品名から探す</p>
      </div>
      <div className="home-action">
        <button className="home-card" type="button" onClick={onSell}>売る</button>
        <p>写真と商品名から出品</p>
      </div>
    </div>
  );
}

function App() {
  const [view, setView] = useState('home');
  const [afterLogin, setAfterLogin] = useState('home');
  const [listingStarted, setListingStarted] = useState(false);
  const [searchVersion, setSearchVersion] = useState(0);
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState('');

  function openAuth(next) {
    setAfterLogin(next);
    setView('auth');
  }

  function goHome() {
    setSearchVersion((version) => version + 1);
    setListingStarted(false);
    setView('home');
  }

  async function signOut() {
    setAuthError('');
    try {
      await request('auth/logout', {}, session.token);
      setSession(null);
      goHome();
    } catch (error) {
      setAuthError(error.message);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="header-content">
          <button className="brand-link" aria-label="WantsAndNeeds トップへ" type="button" onClick={goHome}>
            <img className="wordmark" src={wordmark} alt="WantsAndNeeds" width="739" height="82" />
          </button>
          <div className="header-actions">
            {session ? <button className="list-button" type="button" onClick={signOut}>ログアウト</button>
              : view !== 'auth' && <button className="list-button" type="button" onClick={() => openAuth(view)}>ログイン</button>}
          </div>
        </div>
      </header>
      <main>
        {authError && <p className="error" role="alert">{authError}</p>}
        {view === 'home' && <HomeView onBuy={() => setView('search')} onSell={() => {
          setListingStarted(true);
          setView('listing');
        }} />}
        <div hidden={view !== 'search'}><SearchView key={searchVersion} session={session} onLogin={() => openAuth('search')} /></div>
        {listingStarted && <div hidden={view !== 'listing'}>
          <ListingView session={session} onLogin={() => openAuth('listing')} />
        </div>}
        {view === 'auth' && <AuthView onLogin={(accountSession) => { setSession(accountSession); setView(afterLogin); }} />}
      </main>
    </>
  );
}

createRoot(document.getElementById('app')).render(<App />);

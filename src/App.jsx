import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import wordmark from './assets/wantsandneeds-wordmark.svg';
import { filterAdditionalQuestions } from './listing-questions.js';
import { newHeadphonePrice } from './headphone-new-price.js';
import { demoHeadphonePriceReference } from './demo-headphone-model.js';
import { headphonePriceReference, pricePosition } from './headphone-price-model.js';
import { generatedHeadphoneImage } from './headphone-images.js';

const yen = new Intl.NumberFormat('ja-JP');
const money = (value) => yen.format(value) + '円';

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
  const response = await fetch(apiUrl(path), options).catch(() => {
    throw new Error('通信に失敗しました。');
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const error = new Error(data?.error || '通信に失敗しました。');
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

function productImage(item, headphones) {
  if (item.has_photo) {
    return { src: apiUrl(`listings/${encodeURIComponent(item.id)}/photo`),
      alt: item.name + 'の出品写真', label: null };
  }
  return headphones ? generatedHeadphoneImage(item) : null;
}

function tone(value) {
  if (['新品', '動作確認済み', '中古・目立つ傷なし', 'ノイキャン対応'].includes(value)) return 'good';
  return /傷あり|不具合|ジャンク|未確認|ノイキャン非対応/.test(value) ? 'caution' : 'neutral';
}

function Tags({ attributes, keys }) {
  return <span className="tag-row">{keys.filter((key) => attributes[key]).map((key) =>
    <span className={'tag tone-' + tone(attributes[key])} key={key}>{attributes[key]}</span>)}</span>;
}

const conditionModes = [{ key: 'required', label: '必須条件' }, { key: 'preferred', label: '任意条件' }];
const opposingMode = (mode) => mode === 'required' ? 'preferred' : 'required';
const duplicateConditionError = '同じ条件を必須・任意の両方に指定できません。';
const conditionText = (value = '') => value.normalize('NFKC').trim().toLowerCase();

function conditionLabel(value) {
  const label = conditionText(value).replace(/\?+$/, '').trim();
  if (label === '総合状態') return '状態';
  if (label === '動作') return '動作確認';
  return label;
}

function sameCondition(a, b) {
  const value = conditionText(a?.value);
  return Boolean(value && conditionLabel(a?.label) && value === conditionText(b?.value)
    && conditionLabel(a.label) === conditionLabel(b?.label));
}

function manualDuplicates(fields, selected, manual, mode) {
  const other = opposingMode(mode);
  const choice = manual[mode];
  return sameCondition(choice, manual[other]) || fields.some((field) =>
    selected[other]?.[field.key]?.some((value) => sameCondition(choice, { label: field.label, value })));
}

function ConditionPanel({ draft, selected, manual, session, generated, questionStatus, busy,
  changeCondition, changeManual, loadSuggestions, suggestSearchQuestions, categoryInput }) {
  const fields = draft.fields.filter(({ values }) => values.length);
  const anc = fields.findIndex(({ key }) => key === 'anc');
  if (anc > 0) fields.unshift(...fields.splice(anc, 1));
  const suggestions = [...new Set([...(draft.localQuestions ?? genericQuestions), ...generated])];
  return <>
    <div className="condition-toolbar">
      <label htmlFor="search-category">検索カテゴリ</label>
      <select id="search-category" ref={categoryInput} value={draft.categoryKey ?? ''} disabled={busy}
        onChange={(event) => loadSuggestions(event.target.value)}>
        <option value="">すべてのカテゴリ</option>
        {draft.categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
      </select>
      {draft.categoryHint && <button type="button" className="list-button primary-button" disabled={busy}
        onClick={() => loadSuggestions(draft.categoryHint.key)}>学習モデルの候補：{draft.categoryHint.label}で絞る</button>}
      {session && <button type="button" className="list-button gemini-button primary-button" disabled={busy}
        onClick={suggestSearchQuestions}>Geminiで条件候補を追加</button>}
      {questionStatus && <small role="status">{questionStatus}</small>}
    </div>
    <datalist id="question-suggestions">{suggestions.map((option) => <option key={option} value={option} />)}</datalist>
    <div className="condition-columns" aria-label="条件一覧" tabIndex={0}>
      {conditionModes.map(({ key: mode, label }) => {
        const other = opposingMode(mode);
        const duplicate = manualDuplicates(fields, selected, manual, mode);
        const count = Object.values(selected[mode] ?? {}).flat().length;
        return <section className="condition-column" aria-labelledby={'mode-' + mode} key={mode}>
          <h2 id={'mode-' + mode}>{label}{count ? ' (' + count + ')' : ''}</h2>
          {fields.map(({ key, label, values }) =>
            <fieldset className="condition-panel-group" key={key}>
              <legend>{label}</legend>
              <div className="condition-grid">
                {values.map((value) => {
                  const checked = selected[mode]?.[key]?.includes(value) ?? false;
                  const unavailable = !checked && (selected[other]?.[key]?.includes(value)
                    || sameCondition({ label, value }, manual[other]));
                  return <label className={'condition-option tone-' + tone(value)} key={value}>
                    <input type="checkbox" checked={checked} disabled={Boolean(unavailable)}
                      onChange={(event) => changeCondition(mode, key, value, event.target.checked)} />
                    <span>{value}</span>
                  </label>;
                })}
              </div>
            </fieldset>)}
          <fieldset className="condition-panel-group custom-condition">
            <legend>条件を手入力</legend>
            <div className="topic-buttons" aria-label="入力候補">
              {suggestions.map((option) => <button type="button" className="list-button" key={option}
                onClick={() => changeManual(mode, 'label', option)}>{option}</button>)}
            </div>
            <input aria-label="項目名" placeholder="項目名" list="question-suggestions"
              value={manual[mode]?.label ?? ''} maxLength={40}
              onChange={(event) => changeManual(mode, 'label', event.target.value)} />
            <input aria-label="希望する回答" placeholder="希望する回答" aria-invalid={duplicate}
              aria-describedby={duplicate ? 'duplicate-' + mode : undefined} value={manual[mode]?.value ?? ''}
              maxLength={100} onChange={(event) => changeManual(mode, 'value', event.target.value)} />
            {duplicate && <small id={'duplicate-' + mode} className="error" role="status">{other === 'required' ? '必須' : '任意'}条件に設定済みです。</small>}
          </fieldset>
        </section>;
      })}
    </div>
  </>;
}

function priceBandsFromResults(items) {
  const listed = items.filter(({ status }) => status !== 'sold');
  if (!listed.length) return [];
  const prices = listed.map(({ price }) => price);
  const step = Math.max(500, Math.ceil((Math.max(...prices) - Math.min(...prices) + 1) / 5000) * 1000);
  const bands = new Map();
  for (const item of listed) {
    const lower = Math.floor((item.price - 1) / step) * step + 1;
    const upper = Math.min(100000000, lower + step - 1);
    const band = bands.get(lower) ?? { lower, upper, example: item };
    if (Math.abs(2 * item.price - lower - upper) < Math.abs(2 * band.example.price - lower - upper)) band.example = item;
    bands.set(lower, band);
  }
  return [...bands.values()].sort((a, b) => a.lower - b.lower);
}

const bandLabel = ({ lower, upper }) => money(lower) + '〜' + money(upper);
const bandID = ({ lower, upper }) => lower + ':' + upper;

function PriceControls({ bands, filter, onFilter }) {
  const [input, setInput] = useState(() => filter && !filter.lower ? String(filter.upper) : '');
  const [error, setError] = useState('');
  const active = filter?.lower ? bandID(filter) : '';

  function chooseBand(band) {
    setInput('');
    setError('');
    onFilter(active === bandID(band) ? null : { lower: band.lower, upper: band.upper });
  }

  return <section className="price-tools" aria-label="価格帯">
    <div className="price-controls">
      <h2>価格帯</h2>
      <form className="upper-form" onSubmit={(event) => {
        event.preventDefault();
        const amount = input.trim() ? parseYen(input) : null;
        if (input.trim() && amount === null) { setError('上限は1〜100,000,000円の整数で入力してください。'); return; }
        setError(''); onFilter(amount === null ? null : { upper: amount });
      }}>
        <div className="compact-input"><label htmlFor="budget">予算上限</label>
          <input id="budget" type="text" inputMode="numeric" placeholder="円" value={input}
            onChange={(event) => setInput(event.target.value)} /></div>
        <button type="submit" className="list-button primary-button">適用</button>
        <button type="button" className="list-button" onClick={() => { setInput(''); setError(''); onFilter(null); }}>解除</button>
      </form>
    </div>
    {error && <small role="alert">{error}</small>}
    {active && !bands.some((band) => bandID(band) === active) && <small>{bandLabel(filter)}（選択中）</small>}
    {bands.length > 0 && <div className="band-strip">
      {bands.map((band) => {
        const sample = band.example;
        const photo = productImage(sample, sample.category === 'headphones');
        return <button type="button" key={bandID(band)} className="band-choice"
          data-band={bandID(band)} data-example-id={sample.id} aria-pressed={active === bandID(band)}
          onClick={() => chooseBand(band)}>
          <strong>{bandLabel(band)}</strong>
          <span className="band-product">
            {photo && <img src={photo.src} alt={photo.alt} data-image-key={photo.key} />}
            <span><span className="band-name">{sample.name} · {money(sample.price)}</span>
              <Tags attributes={sample.attributes} keys={['brand', 'condition', 'operation']} /></span>
          </span>
        </button>;
      })}
    </div>}
  </section>;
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
          <button type="button" className="list-button primary-button" onClick={purchase} disabled={busy}>購入を確定</button>
          <button type="button" className="list-button" onClick={() => setConfirming(false)} disabled={busy}>キャンセル</button>
        </>
      ) : (
        <button type="button" className="list-button primary-button" onClick={() => session ? setConfirming(true) : onLogin()}>購入する</button>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}

function NewPriceReference({ item }) {
  const reference = newHeadphonePrice(item);
  if (!reference) return null;
  return (
    <details className="new-price-reference">
      <summary>新品参考（国内メーカー直販） · {money(reference.priceJpy)}（税込）</summary>
      <div>
        <p>掲載時の商品価格。送料は含めていません。デモ購入額は上の出品価格です。</p>
        <p>{reference.variant} · 確認日 <time dateTime={reference.checkedOn}>{reference.checkedOn}</time></p>
        <p>{reference.shipping}</p>
        <p className="new-price-links">
          <a href={reference.sourceUrl} target="_blank" rel="noreferrer">{reference.seller}の価格出典</a>
          <a href={reference.shippingUrl} target="_blank" rel="noreferrer">送料の案内</a>
        </p>
      </div>
    </details>
  );
}

function Results({ items, session, onLogin, onSold, onReviewConditions }) {
  return <section className="result-scroll" aria-labelledby="results-heading" tabIndex={0}>
    <header className="section-heading">
      <h2 id="results-heading">検索結果</h2><p className="result-count">{items.length}件</p>
    </header>
    {items.length === 0 ? <div className="empty">
      <h3>条件に合う商品はありません</h3>
      <button className="list-button" type="button" onClick={onReviewConditions}>条件を見直す</button>
    </div> : <ul className="product-list">
      {items.map((item) => {
        const photo = productImage(item, item.category === 'headphones');
        return <li className="product-card" key={item.id} data-product-id={item.id}>
          <div className="compact-product">
            {photo && <img className="card-thumbnail" src={photo.src} alt={photo.alt} loading="lazy"
              data-image-key={photo.key} data-image-kind={photo.kind} />}
            <div className="product-heading"><h3>{item.name}</h3><p className="price">{money(item.price)}</p></div>
          </div>
          {item.related && <p className="attributes">関連商品</p>}
          <Tags attributes={item.attributes} keys={['brand','condition','operation','anc','connection','item_kind','color','size','strings','layout']} />
          {(item.description || item.checks?.length > 0) && <details className="product-details"><summary>商品詳細</summary>
            {item.description && <p className="description">{item.description}</p>}
            {item.checks?.length > 0 && <dl className="listing-checks">
              {item.checks.filter(({ id, value }) => value !== 'unanswered'
                && id !== 'overall_condition' && (id !== 'operation' || !item.attributes.operation))
                .map(({ id, label, answer }) => <div key={id ? 'id:' + id : 'text:' + label}><dt>{label}</dt><dd>{answer}</dd></div>)}
            </dl>}
          </details>}
          <NewPriceReference item={item} />
          {item.preferredMatches.length > 0 && <p className="difference">任意条件に一致 · {item.preferredMatches.join('、')}</p>}
          {item.differences.length > 0 && <details className="product-details"><summary>希望との差</summary>
            {item.differences.map(({ label, desired, actual }) => label + 'は' + actual + '（希望：' + desired + '）').join('、')}
          </details>}
          <PurchaseAction item={item} session={session} onLogin={onLogin} onSold={onSold} />
        </li>;
      })}
    </ul>}
  </section>;
}

const genericQuestions = ['傷・汚れの詳細', '付属品の内訳'];

function SearchView({ session, onLogin, onStarted, onHome }) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);
  const categoryInput = useRef(null);
  const [filter, setFilter] = useState(null);
  const [mobilePanel, setMobilePanel] = useState('conditions');
  const [selected, setSelected] = useState({});
  const [manual, setManual] = useState({});
  const [generated, setGenerated] = useState([]);
  const [questionStatus, setQuestionStatus] = useState('');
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
      onStarted();
      setMobilePanel('conditions');
      setResults(null);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function suggestSearchQuestions() {
    setBusy(true);
    setQuestionStatus('');
    setGenerated([]);
    try {
      const data = await request('listings/questions', {
        name: query.trim(), includeCategory: true, includeComparison: true,
      }, session.token);
      const questions = data.category
        ? filterAdditionalQuestions(data.questions, draft.fields).filter((label) => !draft.localQuestions?.includes(label))
        : [];
      setGenerated(questions);
      if (!questions.length) setQuestionStatus('Geminiの追加候補はありません。');
    } catch {
      setQuestionStatus('Geminiに接続できません。画面の条件で続けられます。');
    } finally {
      setBusy(false);
    }
  }

  function changeManual(mode, key, value) {
    if (error === duplicateConditionError) setError('');
    setManual((previous) => ({ ...previous, [mode]: { ...previous[mode], [key]: value } }));
  }

  function changeCondition(mode, key, value, checked) {
    if (error === duplicateConditionError) setError('');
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
    if (conditionModes.some(({ key }) => manualDuplicates(draft.fields, selected, manual, key))) {
      setError(duplicateConditionError);
      return;
    }
    const manualConditions = {};
    for (const [mode, choice] of Object.entries(manual)) {
      const label = choice.label?.trim() ?? '';
      const value = choice.value?.trim() ?? '';
      if (value && !label) {
        setError('手入力の項目名を入力してください。');
        return;
      }
      if (label && value) manualConditions[mode] = { label, value };
    }
    setBusy(true);
    setError('');
    setResults(null);
    try {
      setResults((await request('search', {
        query, category: draft.categoryKey ?? null, budget: 100000000, conditions: selected,
        ...(Object.keys(manualConditions).length ? { manualConditions } : {}),
      })).items);
      setMobilePanel('results');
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
          <button type="submit" className="search-button" disabled={busy}>条件を見る</button>
        </form>
      </section>
    );
  }

  const bands = results ? priceBandsFromResults(results) : [];
  const visible = (results ?? []).filter((item) => !filter || (item.price <= filter.upper && item.price >= (filter.lower ?? 1)));
  function reviewConditions() {
    setMobilePanel('conditions');
    requestAnimationFrame(() => categoryInput.current?.focus());
  }

  return <section className="buy-workspace">
    <div className="page-heading buy-heading">
      <h1>{query}</h1>
      <button className="list-button" type="button" onClick={onHome} disabled={busy}>商品名を変更</button>
    </div>
    {results && <div className="segmented mobile-switch" aria-label="検索画面">
      <button type="button" aria-pressed={mobilePanel === 'conditions'} onClick={reviewConditions}>条件</button>
      <button type="button" aria-pressed={mobilePanel === 'results'} onClick={() => setMobilePanel('results')}>結果 {visible.length}件</button>
    </div>}
    <div className="buy-layout" data-active={mobilePanel}>
      <form className="search-form search-conditions" onSubmit={submit}>
        <ConditionPanel draft={draft} selected={selected} manual={manual} session={session}
          generated={generated} questionStatus={questionStatus} busy={busy} changeCondition={changeCondition}
          changeManual={changeManual} loadSuggestions={loadSuggestions} suggestSearchQuestions={suggestSearchQuestions}
          categoryInput={categoryInput} />
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="search-button buy-submit" disabled={busy}>条件に合う商品を探す</button>
      </form>
      {results && <div className="buy-output">
        <PriceControls bands={bands} filter={filter} onFilter={setFilter} />
        <Results items={visible} session={session} onLogin={onLogin} onReviewConditions={reviewConditions}
          onSold={(id) => setResults((items) => items?.map((item) => item.id === id ? { ...item, status: 'sold' } : item) ?? null)} />
      </div>}
    </div>
  </section>;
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
      <h3 id="listing-price-heading" tabIndex={-1}>価格設定</h3>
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

function PriceAssessment({ text, reference, missingLabel = '比較データなし' }) {
  const amount = parseYen(text);
  const position = pricePosition(amount, reference);
  const label = { low: '安め', within: '相場内', high: '強気',
    unknown: reference ? '価格未入力' : missingLabel }[position];

  return (
      <div className="price-assessment">
        <output className="price-position" data-position={position}>{label}</output>
        {reference && <small>{reference.label}{reference.basis ? ' · ' + reference.basis : ''} · {money(reference.lower)}〜{money(reference.upper)}</small>}
      </div>
  );
}

function ListingView({ session, onLogin, onStarted, onHome }) {
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [modelValue, setModelValue] = useState('unanswered');
  const [modelText, setModelText] = useState('');
  const [condition, setCondition] = useState('unanswered');
  const [priceFeatures, setPriceFeatures] = useState({});
  function updatePriceFeature(key, value) {
    setPriceFeatures((previous) => ({ ...previous, [key]: value }));
  }
  const [suggestedIds, setSuggestedIds] = useState([]);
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

  async function loadCategories() {
    setCategoriesError('');
    try {
      setCategories(await request('categories'));
    } catch (problem) {
      setCategoriesError(problem.message);
    }
  }

  useEffect(() => { loadCategories(); }, []);

  const categoryInfo = categories.find((entry) => entry.key === category);
  const comparisonFields = categoryInfo?.comparisonFields ?? [];
  const fields = categoryInfo?.fields.filter(({ key }) => key !== 'condition' && key !== 'operation') ?? [];
  const additionalQuestions = filterAdditionalQuestions(questions ?? [], [...fields, ...comparisonFields]);

  function listingFrom(form) {
    const values = new FormData(form);
    const price = parseYen(values.get('price'));
    if (price === null) {
      setError(invalidListingPrice);
      return null;
    }
    const attributes = Object.fromEntries(fields.map(({ key }) => [key, values.get(key)]));
    attributes.brand = values.get('brand');
    const checks = Object.fromEntries(additionalQuestions
      .map((label, index) => [label, values.get(`check-${index}`)?.trim()])
      .filter(([, answer]) => answer));
    const comparison = Object.fromEntries(comparisonFields.map(({ id }) => [id, values.get('compare-' + id)]));
    if (comparison.model_number === 'specified') {
      comparison.model_number = { value: 'specified', text: values.get('model-number-text') };
    }
    return { category, name: name.trim(), description: values.get('description'), price, attributes, checks, comparison };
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

  async function localListingQuestions() {
    const params = new URLSearchParams({ query: name.trim(), profileOnly: 'true' });
    const profile = await request('suggestions?' + params).catch(() => null);
    setCategory(profile?.categoryKey ?? 'other');
    setSuggestedIds([]);
    setQuestions(profile?.localQuestions ?? genericQuestions);
  }

  async function suggest(event) {
    event.preventDefault();
    if (!name.trim() || photoError) return;
    if (!session) { onLogin(); return; }
    setLoading(true);
    setError('');
    try {
      const data = await request('listings/questions', {
        name: name.trim(), includeCategory: true, includeComparison: true,
      }, session.token);
      if (!data.category) {
        await localListingQuestions();
      } else {
        setCategory(data.category);
        setSuggestedIds(data.comparisonIds ?? []);
        setQuestions(data.questions);
      }
    } catch {
      await localListingQuestions();
    } finally {
      setLoading(false);
      onStarted();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!parseYen(priceText)) {
      setError(invalidListingPrice);
      event.currentTarget.querySelector('#listing-price')?.focus();
      return;
    }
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

  function changeCategory(event) {
    setCategory(event.target.value);
    setBrand('');
    setModelValue('unanswered');
    setModelText('');
    setCondition('unanswered');
    setPriceFeatures({});
  }

  async function useLocalQuestions() {
    if (!name.trim() || photoError) return;
    setLoading(true);
    setError('');
    await localListingQuestions();
    setLoading(false);
    onStarted();
  }

  const categoryInput = <div className="field">
    <label htmlFor="category">カテゴリ</label>
    <select id="category" required value={category} onChange={changeCategory}>
      <option value="">選択してください</option>
      {categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
    </select>
  </div>;
  const controls = categoryInfo ? [
    <div className="field" key="brand">
      <label htmlFor="brand">{categoryInfo.brandRequired ? 'ブランド' : 'ブランド（任意）'}</label>
      <input type="text" id="brand" name="brand" maxLength={40} value={brand}
        onChange={(event) => setBrand(event.target.value)} required={categoryInfo.brandRequired} />
    </div>,
    ...comparisonFields.map(({ id, label, options }) => <div className="field" key={id}>
      <label htmlFor={'compare-' + id}>{label}{suggestedIds.includes(id) && <small> · 確認候補</small>}</label>
      <select id={'compare-' + id} name={'compare-' + id} defaultValue="unanswered"
        onChange={(event) => {
          if (id === 'model_number') setModelValue(event.target.value);
          if (id === 'overall_condition') setCondition(event.target.value);
          if (id === 'operation') updatePriceFeature('operation', event.target.value);
        }}>
        {options.map(({ value, label: optionLabel }) => <option key={value} value={value}>{optionLabel}</option>)}
      </select>
      {id === 'model_number' && modelValue === 'specified' && <>
        <label htmlFor="model-number-text">型番の表記</label>
        <input type="text" id="model-number-text" name="model-number-text" maxLength={80} required
          value={modelText} onChange={(event) => setModelText(event.target.value)} />
      </>}
    </div>),
    ...fields.map(({ key, label, values, required }) =>
      <Select key={key} id={'listing-' + key} label={label} values={values} name={key} required={required}
        onChange={key === 'connection' ? (event) => updatePriceFeature('connection', event.target.value) : undefined} />),
  ] : [];
  const priceInput = { ...priceFeatures, category, condition };
  const compareLive = __WAN_SUBMISSION_DEMO__ && questions !== null && !saved && category !== 'headphones';
  const comparisonKey = compareLive && category && name.trim() &&
    ['new', 'used_clean', 'used_damaged'].includes(condition) ? JSON.stringify({
      query: name.trim(), category, condition, operation: priceFeatures.operation ?? '',
      brand: brand.trim(), model: modelValue === 'specified' ? modelText.trim() : '',
    }) : '';
  const [comparison, setComparison] = useState(null);
  const comparisonToken = session?.token;
  useEffect(() => {
    if (!comparisonKey) return;
    let active = true;
    const timer = setTimeout(() => {
      request('demo-price-band', JSON.parse(comparisonKey), comparisonToken)
        .then(({ reference }) => { if (active) setComparison({ key: comparisonKey, token: comparisonToken, reference }); })
        .catch(() => { if (active) setComparison({ key: comparisonKey, token: comparisonToken, reference: null }); });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [comparisonKey, comparisonToken]);
  const reference = category === 'headphones'
    ? (__WAN_HEADPHONE_PRICE_MODEL__
      ? headphonePriceReference(__WAN_HEADPHONE_PRICE_MODEL__, priceInput)
      : demoHeadphonePriceReference(__WAN_DEMO_HEADPHONE_MODEL__, priceInput))
    : (comparisonKey && comparison?.key === comparisonKey && comparison.token === comparisonToken
      ? comparison.reference : null);

  return <section className="sell-workspace">
    {questions === null && <h1>売る</h1>}
    {categoriesError && <div>
      <p className="error" role="alert">{categoriesError}</p>
      <button type="button" className="list-button" onClick={loadCategories}>カテゴリを再読み込み</button>
    </div>}
    <form className="search-form sell-start" hidden={questions !== null} onSubmit={suggest}>
      <div className="field">
        <div className="photo-stage">
          {preview && <img className="listing-photo" src={preview} alt="選択した商品写真" />}
          <div className="field"><label htmlFor="listing-photo">写真（任意）</label>
            <input id="listing-photo" ref={photoInput} type="file" accept=".jpg,.jpeg,.png,.webp" disabled={loading} onChange={selectPhoto} /></div>
          {preview && <button type="button" className="list-button" disabled={loading} onClick={clearPhoto}>写真を外す</button>}
        </div>
        {photoError && <p className="error" role="alert">{photoError}</p>}
      </div>
      <div className="field"><label htmlFor="listing-name">商品名</label>
        <input type="text" id="listing-name" value={name} maxLength={100} required disabled={loading}
          onChange={(event) => setName(event.target.value)} /></div>
      <div className="step-nav">
        <button type="submit" className="search-button proposal-button" disabled={loading || !name.trim() || !!photoError}>
          {loading ? '候補を取得中' : 'カテゴリ・入力項目を提案'}
        </button>
        <button type="button" className="list-button primary-button" disabled={loading || !name.trim() || !!photoError}
          onClick={useLocalQuestions}>手入力で続ける</button>
      </div>
    </form>
    {questions !== null && <form className="sell-steps" onSubmit={submit}>
      <div className="page-heading sell-heading"><h1>売る</h1><button type="button"
        className="list-button" disabled={busy} onClick={onHome}>トップへ</button></div>
      <div className="sell-step-grid">
        <aside className="search-form sell-summary">
          {preview ? <img className="listing-photo" src={preview} alt="選択した商品写真" /> : <small>写真なし</small>}
          <h2>{name}</h2>
        </aside>
        {saved ? <section className="search-form">
          <p role="status">出品を登録しました。</p>
          <button type="button" className="list-button primary-button" onClick={onHome}>続けて出品</button>
        </section> : <section className="search-form sell-editor" aria-label="商品の情報と価格">
          <div className="sell-fields-scroll" tabIndex={0} aria-label="出品入力欄">
            <div className="sell-fields-heading">
              <h2>商品の情報</h2>
              <button type="button" className="list-button"
                onClick={() => document.getElementById('listing-price-heading')?.focus()}>価格設定へ</button>
            </div>
            <div className="sell-controls" key={category} aria-busy={busy}>
              {categoryInput}
              {controls}
              {category === 'headphones' && <>
                <div className="field">
                  <label htmlFor="price-item-kind">比較対象<span className="comparison-hint">（デモ価格の目安が分かるので選択をおすすめします）</span></label>
                  <select id="price-item-kind" value={priceFeatures.itemKind ?? ''}
                    onChange={(event) => updatePriceFeature('itemKind', event.target.value)}>
                    <option value="">未回答</option>
                    <option value="body">ヘッドホン本体</option>
                    <option value="other">付属品のみ・ジャンク・セット品</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="price-anc">ノイズキャンセリング</label>
                  <select id="price-anc" value={priceFeatures.anc ?? ''}
                    onChange={(event) => updatePriceFeature('anc', event.target.value)}>
                    <option value="">未回答</option>
                    <option value="yes">あり</option>
                    <option value="no">なし</option>
                  </select>
                </div>
              </>}
            </div>
            {additionalQuestions.length > 0 && <fieldset className="sell-controls extra-fields" key={'extra-' + category}>
              <legend>確認項目（任意）</legend>
              {additionalQuestions.map((label, index) => {
                const id = 'check-' + index;
                return <div className="field" key={label}><label htmlFor={id}>{label}</label>
                  <input type="text" id={id} name={id} maxLength={100} /></div>;
              })}
            </fieldset>}
            <div className="field sell-description">
              <label htmlFor="description">商品説明（任意）</label>
              <textarea id="description" name="description" maxLength={600} rows={3} />
            </div>
            <ListingPrice text={priceText} setText={(value) => {
              setPriceText(value);
              if (error === invalidListingPrice && parseYen(value) !== null) setError('');
            }} />
          </div>
          <div className="sell-footer">
            {error && <p role="alert" className="error">{error}</p>}
            <PriceAssessment text={priceText} reference={reference}
              missingLabel={compareLive ? '比較データ不足' : undefined} />
            <button type="submit" className="search-button" disabled={!categoryInfo || busy}>出品</button>
          </div>
        </section>}
      </div>
    </form>}
  </section>;
}

function DemoMemo({ sell = false }) {
  return <aside className="demo-memo" aria-label="デモ用メモ">
    <strong>デモ用メモ：</strong>
    {sell ? <>
      <p>任意の出品したい商品名を入力し、ボタンを押すと、商品に合った入力項目の候補が表示されます。表示された項目のうち、商品に当てはまるものを選びます。写真は選択してもしなくても大丈夫です。</p>
      <p>（価格設定を試すならヘッドホンがおすすめです。出品数が多く、条件に合ったデモ価格の目安を基準にした判定を確認できます。）</p>
    </> : <>
      <p>任意の商品名やキーワードを入力すると、商品に合った条件の候補が表示されます。欲しい条件にチェックを入れて検索してください。</p>
      <p>（ヘッドホンの出品を多めに用意しているので、試してみてください。機能が分かりやすいと思います。）</p>
    </>}
  </aside>;
}

function AuthView({ onLogin }) {
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registered, setRegistered] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const minimum = 12;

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
          <label htmlFor="auth-password">パスワード{registering && ('（' + minimum + '文字以上）')}</label>
          <input id="auth-password" className="account-input" type="password"
            autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? minimum : 1}
            maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="search-button" disabled={busy}>{registering ? '登録する' : 'ログイン'}</button>
        <button type="button" className={registering ? 'list-button' : 'list-button primary-button'} disabled={busy}
          onClick={() => { setRegistering(!registering); setRegistered(false); setError(''); setPassword(''); }}>
          {registering ? 'ログインに戻る' : '新規登録'}
        </button>
      </form>
    </>
  );
}

function App() {
  const [view, setView] = useState('home');
  const [afterLogin, setAfterLogin] = useState('home');
  const [searchVersion, setSearchVersion] = useState(0);
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState('');

  function openAuth(next) {
    setAfterLogin(next);
    setView('auth');
  }

  function goHome() {
    setSearchVersion((version) => version + 1);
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
              : view !== 'auth' && <button className="list-button primary-button" type="button" onClick={() => openAuth(view)}>ログイン</button>}
          </div>
        </div>
      </header>
      <main>
        {authError && <p className="error" role="alert">{authError}</p>}
        <div className={view === 'home' ? 'home-panels' : 'flow-panels'} hidden={view === 'auth'}>
          <div hidden={view !== 'home' && view !== 'search'}>
            <SearchView key={searchVersion} session={session} onLogin={() => openAuth('search')}
              onStarted={() => setView('search')} onHome={goHome} />
            {__WAN_SUBMISSION_DEMO__ && view === 'home' && <DemoMemo />}
          </div>
          <div hidden={view !== 'home' && view !== 'listing'}>
            <ListingView key={searchVersion} session={session} onLogin={() => openAuth(view)}
              onStarted={() => setView('listing')} onHome={goHome} />
            {__WAN_SUBMISSION_DEMO__ && view === 'home' && <DemoMemo sell />}
          </div>
        </div>
        {view === 'auth' && <AuthView onLogin={(accountSession) => { setSession(accountSession); setView(afterLogin); }} />}
        {__WAN_SUBMISSION_DEMO__ && view === 'home' && <details className="demo-credits">
          <summary>デモ在庫と素材の出典</summary>
          <p>価格・状態・取引は架空のデモです。ヘッドホンの参考画像は生成画像です。</p>
          <p>商品名の一部に Amazon Berkeley Objects（Amazon、<a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html#attribution">データと作成者のクレジット</a>、
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>）および
            <a href="https://www.ndl.go.jp/data/data_service/quickguide">国立国会図書館の全国書誌データ</a>を使用し、デモ用に加工しています。</p>
        </details>}
      </main>
    </>
  );
}

createRoot(document.getElementById('app')).render(<App />);

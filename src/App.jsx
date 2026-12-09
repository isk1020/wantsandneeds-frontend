import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import categoryIllustrations from './assets/category-illustrations.webp';

const yen = new Intl.NumberFormat('ja-JP');
const money = (value) => yen.format(value) + '円';
const sources = { sample: 'サンプル出品価格', listing: '登録された出品価格' };

function parseYen(text) {
  const normalized = String(text).normalize('NFKC').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized)) return null;
  const value = Number(normalized.replaceAll(',', ''));
  return Number.isSafeInteger(value) && value >= 1 && value <= 100000000 ? value : null;
}

async function request(path, body) {
  const options = body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  };
  const response = await fetch(__WAN_API_ORIGIN__ + '/api/' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '通信に失敗しました。');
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

function Results({ items }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [items]);

  return (
    <section className="results" aria-labelledby="results-heading">
      <header className="section-heading">
        <h2 id="results-heading" tabIndex="-1" ref={heading}>検索結果</h2>
        <p className="result-count">{items.length}件</p>
      </header>
      {items.length === 0 ? (
        <div className="empty"><h3>条件に合う商品はありません</h3></div>
      ) : (
        <ul className="product-list">
          {items.map((item) => (
            <li className="product-card" key={item.id} data-product-id={item.id}>
              <div className="product-heading">
                <h3>{item.name}</h3>
                <p className="price">{money(item.price)}</p>
              </div>
              <p className="attributes">{sources[item.origin]} · {Object.values(item.attributes).join(' · ')}</p>
              {item.description && <p className="description">{item.description}</p>}
              <p className="reason"><strong>推薦理由</strong> {item.reason}</p>
              {item.preferredMatches.length > 0 && <p className="difference">任意条件に一致 · {item.preferredMatches.join('、')}</p>}
              {item.differences.length > 0 && (
                <p className="difference"><strong>希望との違い</strong> {item.differences.map(({ label, desired, actual }) =>
                  `${label}は${actual}（希望：${desired}）`).join('、')}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SearchView() {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);
  const [budget, setBudget] = useState('');
  const [selected, setSelected] = useState({});
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function suggest(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setDraft(await request('suggestions?query=' + encodeURIComponent(query)));
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  function editQuery() {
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
      setResults((await request('search', { query, budget: amount, conditions: selected })).items);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  if (draft === null) {
    return (
      <>
        <h1>商品を探す</h1>
        <form className="search-form" onSubmit={suggest}>
          <div className="field">
            <label htmlFor="product">商品名</label>
            <input id="product" type="text" value={query} placeholder="例：エレキベース"
              maxLength={100} required onChange={(event) => setQuery(event.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="search-button" disabled={busy}>価格帯・条件を見る</button>
        </form>
      </>
    );
  }

  return (
    <>
      <div className="page-heading">
        <h1>{query}</h1>
        <button className="list-button" type="button" onClick={editQuery} disabled={busy}>商品名を変更</button>
      </div>
      {draft.category === null ? (
        <div className="empty"><h2>商品名に合うカテゴリがありません</h2></div>
      ) : (
        <form className="search-form" onSubmit={submit}>
          <PriceBands category={draft.category} bands={draft.bands} budget={budget} onPick={(amount) => setBudget(String(amount))} />
          <Yens id="budget" label="予算の上限" placeholder="上限を入力" value={budget}
            onChange={(event) => setBudget(event.target.value)} />
          <Conditions fields={draft.fields} selected={selected} onChange={changeCondition} />
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="search-button" disabled={busy}>条件に合う商品を探す</button>
        </form>
      )}
      {results && <Results items={results} />}
    </>
  );
}

function ListingView() {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    request('categories').then(setCategories).catch((problem) => setError(problem.message));
  }, []);

  const fields = categories.find((entry) => entry.key === category)?.fields ?? [];

  async function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const price = parseYen(values.get('price'));
    if (price === null) {
      setError('出品価格は1〜100,000,000円の整数で入力してください。');
      return;
    }
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const attributes = Object.fromEntries(fields.map(({ key }) => [key, values.get(key)]));
      attributes.brand = values.get('brand');
      await request('listings', {
        category, name: values.get('name'), description: values.get('description'), price, attributes,
      });
      setSaved(true);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>出品する</h1>
      <form className="search-form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="category">カテゴリ</label>
          <div className="select-wrap">
            <select id="category" value={category} required disabled={busy}
              onChange={(event) => { setCategory(event.target.value); setSaved(false); }}>
              <option value="">選択してください</option>
              {categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        {category && (
          <fieldset className="field listing-fields" key={category} disabled={busy || saved}>
            <div className="field">
              <label htmlFor="listing-name">商品名</label>
              <input id="listing-name" name="name" type="text" maxLength={100} required />
            </div>
            <Yens id="listing-price" label="出品価格" name="price" />
            <div className="field">
              <label htmlFor="brand">ブランド</label>
              <input id="brand" name="brand" type="text" maxLength={40} placeholder="不明の場合は「不明」" required />
            </div>
            {fields.map(({ key, label, values }) => (
              <Select key={key} id={'listing-' + key} label={label} values={values} name={key} required />
            ))}
            <div className="field">
              <label htmlFor="description">商品説明（任意）</label>
              <textarea id="description" name="description" maxLength={600} rows={3} />
            </div>
            <button type="submit" className="search-button">出品を登録</button>
          </fieldset>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        {saved && (
          <div className="page-heading">
            <p role="status">出品を登録しました。</p>
            <button className="list-button" type="button" onClick={() => { setCategory(''); setSaved(false); }}>続けて出品</button>
          </div>
        )}
      </form>
    </>
  );
}

function App() {
  const [listing, setListing] = useState(false);
  return (
    <>
      <header className="site-header">
        <div className="header-content">
          <span className="wordmark"><span className="brand-mark" aria-hidden="true">W</span>WantsAndNeeds</span>
          <button className="list-button" type="button" onClick={() => setListing(!listing)}>{listing ? '商品を探す' : '出品'}</button>
        </div>
      </header>
      <main>{listing ? <ListingView /> : <SearchView />}</main>
    </>
  );
}

createRoot(document.getElementById('app')).render(<App />);

import manifest from './headphone-images-manifest.json';
import image0 from './assets/headphones/wh-ch720n.webp';
import image1 from './assets/headphones/wh-xb910n.webp';
import image2 from './assets/headphones/wh-1000xm4.webp';
import image3 from './assets/headphones/live-770nc.webp';
import image4 from './assets/headphones/wh-ch520.webp';
import image5 from './assets/headphones/life-q30.webp';
import image6 from './assets/headphones/life-q35.webp';
import image7 from './assets/headphones/space-one.webp';
import image8 from './assets/headphones/space-q45.webp';
import image9 from './assets/headphones/tune-770nc.webp';
import image10 from './assets/headphones/wh-1000xm5.webp';
import image11 from './assets/headphones/ult-wear.webp';
import image12 from './assets/headphones/ath-s300bt.webp';
import image13 from './assets/headphones/ha-s75n.webp';
import image14 from './assets/headphones/wh-ch510.webp';
import image15 from './assets/headphones/sample-monitor.webp';
import image16 from './assets/headphones/case-ch720n.webp';
import image17 from './assets/headphones/case-xb910n.webp';
import image18 from './assets/headphones/case-q30.webp';
import image19 from './assets/headphones/case-tune770nc.webp';
import image20 from './assets/headphones/case-xm5.webp';
import image21 from './assets/headphones/sample-wireless.webp';

const sources = {
  'wh-ch720n': image0,
  'wh-xb910n': image1,
  'wh-1000xm4': image2,
  'live-770nc': image3,
  'wh-ch520': image4,
  'life-q30': image5,
  'life-q35': image6,
  'space-one': image7,
  'space-q45': image8,
  'tune-770nc': image9,
  'wh-1000xm5': image10,
  'ult-wear': image11,
  'ath-s300bt': image12,
  'ha-s75n': image13,
  'wh-ch510': image14,
  'sample-monitor': image15,
  'case-ch720n': image16,
  'case-xb910n': image17,
  'case-q30': image18,
  'case-tune770nc': image19,
  'case-xm5': image20,
  'sample-wireless': image21,
};
const inventory = new Map();
const samples = new Map();
for (const entry of manifest) {
  for (const key of entry.inventory_keys) inventory.set(key, entry);
  if (entry.sample_id) samples.set(entry.sample_id, entry);
}

export function generatedHeadphoneImage(item) {
  const slot = /^demo-(.+)-\d+$/.exec(item.id)?.[1];
  const entry = slot ? inventory.get(slot) : samples.get(item.id);
  if (!entry || entry.title !== item.name) return null;
  const alt = entry.kind === '型番未指定の参考例'
    ? '型番未指定のヘッドホンの生成イメージ'
    : `${item.name}の生成イメージ（参考色：${entry.color}）`;
  return { src: sources[entry.key], label: 'イメージ画像（生成）', alt, key: entry.key, kind: entry.kind };
}

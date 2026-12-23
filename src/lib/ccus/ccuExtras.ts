import type { CcuListing } from './ccuTypes';

/** Melt (pledge USD) at or below this uses {@link CCU_PURCHASE_BASE_USD_LOW}; above uses {@link CCU_PURCHASE_BASE_USD_HIGH}. */
export const CCU_PURCHASE_PLEDGE_CUTOFF = 15;

export const CCU_PURCHASE_BASE_USD_LOW = 1;
export const CCU_PURCHASE_BASE_USD_HIGH = 2;

export function purchaseBaseUsd(pledge: number): number {
	return pledge <= CCU_PURCHASE_PLEDGE_CUTOFF ? CCU_PURCHASE_BASE_USD_LOW : CCU_PURCHASE_BASE_USD_HIGH;
}

/** Catalog savings share added to purchase: 10% rounded up if saving ≤ 20, else 15% rounded up; 0 if saving ≤ 0. */
export function savingsShareUsd(saving: number): number {
	if (saving <= 0) return 0;
	const rate = saving <= 20 ? 0.1 : 0.15;
	return Math.ceil(saving * rate);
}

/** Purchase price: melt + flat base + savings share. */
export function purchaseTotalUsd(pledge: number, saving: number): number {
	return pledge + purchaseBaseUsd(pledge) + savingsShareUsd(saving);
}

/**
 * One image URL per **destination** ship (`to` field), shared by every CCU that upgrades into that ship.
 * Keys must match the destination ship name (`to` field) exactly.
 *
 * To refresh from CCU Game: run `scripts/extract-ccugame-images-console.js` in the browser console on
 * https://ccugame.app/your-items/ccu and merge keys here.
 */
export const CCU_IMAGE_BY_TO_SHIP: Partial<Record<string, string>> = {
	'600i Explorer': 'https://media.robertsspaceindustries.com/nsl0zel8gmfxl/slideshow.jpg',
	Ballista: 'https://media.robertsspaceindustries.com/fgwmyqm1gd658/slideshow.jpg',
	'C2 Hercules': 'https://media.robertsspaceindustries.com/y9nxh2pyic772/slideshow.jpg',
	'C8X Pisces Expedition': 'https://media.robertsspaceindustries.com/kj7oh12zn2f1l/slideshow.jpg',
	Carrack: 'https://media.robertsspaceindustries.com/bau5bdotm8te8/slideshow.png',
	'Constellation Taurus': 'https://media.robertsspaceindustries.com/mw5k52yzgo7fd/slideshow.jpg',
	Corsair: 'https://media.robertsspaceindustries.com/9y19hajivybqc/slideshow.jpg',
	'Cutlass Steel': 'https://media.robertsspaceindustries.com/mhuiu912ca4d1/slideshow.jpg',
	Defender: 'https://media.robertsspaceindustries.com/nnb2oofnrlni9/slideshow.jpg',
	Eclipse: 'https://media.robertsspaceindustries.com/ej552bji5plg4/slideshow.jpg',
	'F7C-M Super Hornet Heartseeker Mk I':
		'https://media.robertsspaceindustries.com/6ewzke6o3llh6/slideshow.jpg',
	'F7C-M Super Hornet Mk I': 'https://media.robertsspaceindustries.com/pjudaw3yj3odo/slideshow.jpg',
	'Freelancer MAX': 'https://media.robertsspaceindustries.com/myp4kfzlh11jb/slideshow.jpg',
	Hurricane: 'https://media.robertsspaceindustries.com/s4dhqqb1cug2k/slideshow.jpg',
	'L-22 Alpha Wolf': 'https://media.robertsspaceindustries.com/dc1sfdhjkdhgr/slideshow.jpg',
	Mantis: 'https://media.robertsspaceindustries.com/ohk97bvmweor0/slideshow.jpg',
	Mercury: 'https://media.robertsspaceindustries.com/219rro1mjtov6/slideshow.jpg',
	Perseus: 'https://media.robertsspaceindustries.com/1zli0ngsh3vk7/slideshow.jpg',
	Prospector: 'https://media.robertsspaceindustries.com/7rfmcpg9qcpmm/slideshow.jpg',
	Prowler: 'https://media.robertsspaceindustries.com/iaps0ps9oo83s/slideshow.jpg',
	Redeemer: 'https://media.robertsspaceindustries.com/fi748d6hqv9jj/slideshow.jpeg',
	Sabre: 'https://media.robertsspaceindustries.com/5ahkbuex0r8wm/slideshow.jpeg',
	"San'tok.yāi": 'https://media.robertsspaceindustries.com/4s0zrs2svm1n9/slideshow.jpg',
	Scorpius: 'https://media.robertsspaceindustries.com/7u4jmdb7ev4h7/slideshow.jpg',
	'Scorpius Antares': 'https://media.robertsspaceindustries.com/ib2pmees0vrq3/slideshow.jpg',
	Shiv: 'https://media.robertsspaceindustries.com/wzn84c0qyz4ib/slideshow.jpg',
	'Starfarer Gemini': 'https://media.robertsspaceindustries.com/c6423etmvm52z/slideshow.jpg',
	'Starlancer MAX': 'https://media.robertsspaceindustries.com/z6riuxmnb045b/slideshow.jpg',
	Terrapin: 'https://media.robertsspaceindustries.com/c59bnvpymcqr9/slideshow.jpg',
	'Vanguard Harbinger': 'https://media.robertsspaceindustries.com/enygi6572pnkl/slideshow.jpg',
	Vulture: 'https://media.robertsspaceindustries.com/ryxb5u7q09x06/slideshow.jpg',
	Ironclad: 'https://media.robertsspaceindustries.com/gtz4uouxebp3u/slideshow.jpg',
	Railen: 'https://media.robertsspaceindustries.com/i3aybjtr4j7fq/slideshow.jpg'
};

export type CcuRowView = CcuListing & { displayImage: string | null };

export function attachDisplayImages(rows: CcuListing[]): CcuRowView[] {
	return rows.map((r) => ({
		...r,
		displayImage: CCU_IMAGE_BY_TO_SHIP[r.to] ?? null
	}));
}

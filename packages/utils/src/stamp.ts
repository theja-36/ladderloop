/**
 * Inks a postage stamp can be printed in (the web's `Stamp` and the phone's). Each pairs with cream lettering at 4.5:1
 * or better, and the same name always gets the same ink, so an employer keeps its colour on every screen and device.
 */
export const STAMP_INKS = [
	"#bb4a30",
	"#9a6214",
	"#357a4e",
	"#336fa0",
	"#8a5ca8",
	"#1d786d",
	"#a84f66",
	"#8d6025",
] as const;

/** Cream lettering printed on every ink. */
export const STAMP_LETTERING = "#fff8ee";

/** The ink for what a stamp is for (an employer's name). Stable: a string hash, not random. */
export function stampInk(seed: string): (typeof STAMP_INKS)[number] {
	let hash = 0;
	for (const character of seed) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) | 0;
	return STAMP_INKS[Math.abs(hash) % STAMP_INKS.length] ?? STAMP_INKS[0];
}

/**
 * Flat pastel fills of the web's sticker avatars (LadderLoop look, D-081). Each carries ink lettering (`#14110d`) at 4.5:1
 * or better, and the same name always gets the same fill. The mobile app keeps the inks above.
 */
export const STICKER_FILLS = [
	"#ffe27a",
	"#ffc4b8",
	"#bcd4ff",
	"#bdeccb",
	"#e4cff8",
	"#ffd9a6",
	"#b5ecec",
	"#f8c8df",
] as const;

/** Ink lettering printed on every sticker fill. */
export const STICKER_INK = "#14110d";

/** The fill for what a sticker avatar is for (an employer's name). Same hash as `stampInk`, so it is stable. */
export function stickerFill(seed: string): (typeof STICKER_FILLS)[number] {
	let hash = 0;
	for (const character of seed) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) | 0;
	return STICKER_FILLS[Math.abs(hash) % STICKER_FILLS.length] ?? STICKER_FILLS[0];
}

// Mobile tokens. Layout, type sizes and motion come from the final storyboard (v4, 9 Nov 2026); colours, depth, corners
// and the display face follow the web's v5 "morning post" system (packages/ui/src/styles/globals.css,
// docs/product-v5/design-system.md, 4 Dec 2026).
// Units: React Native points/dp (1 CSS px on the boards = 1 dp). Font sizes in sp/pt.
// Token names in design/layout/*.json and design/COMPONENTS.md are the kebab-case CSS names (ink-3, line-2,
// control-border, st-saved...). cssName() converts these camelCase keys to them.
// dangerFill (filled danger buttons, swipe actions; white text) and warnMark (indicator dots) are the v3 contrast tokens.
// Pure data, no imports: reference/motion.tsx turns the curves into Reanimated and React Navigation easings.

export type ThemeName = "light" | "dark";

const lightColors = {
	bg: "#F6F2EA", // warm paper desk
	surface: "#FFFDF9",
	raised: "#FFFFFF",
	sunken: "#EFE9DE",
	line: "#E8E1D4",
	line2: "#D6CCBB",
	controlBorder: "#8C8375",
	ink: "#1E1A15",
	ink2: "#4F473D",
	ink3: "#6E655A",
	accent: "#C8472A", // postbox coral
	accentHover: "#B03C22",
	onAccent: "#FFFFFF",
	accentSoft: "#FBE6DC",
	accentText: "#A8391F",
	danger: "#B42335",
	dangerSoft: "#FBE3E6",
	dangerText: "#9E1D2E",
	warn: "#E0A326",
	warnSoft: "#FCEFCF",
	warnText: "#7F5209",
	warnInk: "#2A1F08",
	infoSoft: "#E1EEFA",
	infoText: "#1F5A91",
	hover: "rgba(60, 45, 25, 0.055)",
	press: "rgba(60, 45, 25, 0.1)",
	scrim: "rgba(40, 30, 20, 0.34)",
	scrimSheet: "rgba(40, 30, 20, 0.2)",
	paper: "#FFFFFF",
	stSaved: "#958B7C",
	stApplied: "#3F86C9",
	stScreening: "#1D9B93",
	stInterview: "#D6952A",
	stOffer: "#3F9C5E",
	stClosed: "#C46B5F",
	dangerFill: "#B42335",
	warnMark: "#B7801A",
	// Art palette: illustrations and celebrations only (web --art-*), morning in light, dusk in dark.
	artCoral: "#EE7B5A",
	artMarigold: "#F2A93B",
	artLeaf: "#4F9A6A",
	artSea: "#7FB9DE",
	artSun: "#F6B73C",
	artInk: "#2B241C",
	artPaper: "#FFFAF1",
	artShadow: "rgba(70, 50, 25, 0.14)",
} as const;

const darkColors = {
	bg: "#171512",
	surface: "#1E1B17",
	raised: "#26221D",
	sunken: "#120F0D",
	line: "#2F2A24",
	line2: "#463F36",
	controlBorder: "#7D7468",
	ink: "#F3EDE3",
	ink2: "#C4BBAE",
	ink3: "#A39A8C",
	accent: "#F08A6A",
	accentHover: "#F5A184",
	onAccent: "#2E1008",
	accentSoft: "#3E2219",
	accentText: "#F6AA90",
	danger: "#F0707C",
	dangerSoft: "#431B21",
	dangerText: "#F7A1AA",
	warn: "#EBBB52",
	warnSoft: "#3D2E10",
	warnText: "#F1CF86",
	warnInk: "#2A1F08",
	infoSoft: "#18304A",
	infoText: "#9CCAF5",
	hover: "rgba(255, 240, 220, 0.06)",
	press: "rgba(255, 240, 220, 0.1)",
	scrim: "rgba(0, 0, 0, 0.55)",
	scrimSheet: "rgba(0, 0, 0, 0.5)",
	paper: "#FFFFFF",
	stSaved: "#A99F90",
	stApplied: "#6AA8E0",
	stScreening: "#4BBCB3",
	stInterview: "#E6AD4C",
	stOffer: "#66BB7F",
	stClosed: "#DC8A7E",
	dangerFill: "#C8344A",
	warnMark: "#EBBB52",
	artCoral: "#E0765A",
	artMarigold: "#DFA143",
	artLeaf: "#4C8F64",
	artSea: "#3A6A8E",
	artSun: "#F3C76A",
	artInk: "#1A1612",
	artPaper: "#EFE6D6",
	artShadow: "rgba(0, 0, 0, 0.3)",
} as const;

export const colors = { light: lightColors, dark: darkColors } satisfies Record<
	ThemeName,
	Record<keyof typeof lightColors, string>
>;
export type ColorToken = keyof typeof lightColors;

/** camelCase key → the CSS token name used in the layout dumps ("ink3" → "ink-3", "stSaved" → "st-saved"). */
export const cssName = (key: string) =>
	key
		.replace(/([A-Z])/g, "-$1")
		.replace(/([a-z])(\d)/g, "$1-$2")
		.toLowerCase();

/** CSS box-shadow strings for React Native's `boxShadow` style (New Architecture, RN 0.76+). Warm and soft (web v5). */
export const shadows = {
	light: {
		shCard: "0px 1px 1px 0px rgba(70, 50, 25, 0.04), 0px 2px 6px -2px rgba(70, 50, 25, 0.07)",
		sh1: "0px 1px 2px 0px rgba(70, 50, 25, 0.08)",
		sh2: "0px 1px 2px 0px rgba(70, 50, 25, 0.06), 0px 10px 28px -10px rgba(70, 50, 25, 0.2), 0px 24px 48px -28px rgba(70, 50, 25, 0.16)",
		sh3: "0px 2px 6px 0px rgba(70, 50, 25, 0.08), 0px 22px 44px -14px rgba(70, 50, 25, 0.24), 0px 44px 88px -36px rgba(70, 50, 25, 0.26)",
		shp: "0px 1px 2px 0px rgba(40, 30, 20, 0.08), 0px 14px 38px -12px rgba(40, 30, 20, 0.24)",
	},
	dark: {
		shCard: "0px 1px 2px 0px rgba(0, 0, 0, 0.35)",
		sh1: "0px 1px 2px 0px rgba(0, 0, 0, 0.4)",
		sh2: "0px 1px 2px 0px rgba(0, 0, 0, 0.4), 0px 12px 32px -8px rgba(0, 0, 0, 0.55)",
		sh3: "0px 2px 6px 0px rgba(0, 0, 0, 0.4), 0px 28px 64px -12px rgba(0, 0, 0, 0.7)",
		shp: "0px 1px 2px 0px rgba(0, 0, 0, 0.4), 0px 12px 36px -12px rgba(0, 0, 0, 0.6)",
	},
} as const;

/** Font family names as registered with expo-font (one family per static weight). Adjust to the app's names. */
export const fonts = {
	ui400: "Figtree-Regular",
	ui500: "Figtree-Medium",
	ui600: "Figtree-SemiBold",
	ui700: "Figtree-Bold",
	display: "BricolageGrotesque-SemiBold", // titles, headings and big numbers, at 600 as on the web
	mono: "GeistMono-Regular", // the boards use mono at 500; only Regular ships, so Regular it is
} as const;

type TextToken = { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number };
const ui = (w: 400 | 500 | 600 | 700, size: number, lh: number): TextToken => ({
	fontFamily: fonts[`ui${w}` as const],
	fontSize: size,
	lineHeight: lh,
});
// Display titles take the web's tracking, given in em and converted to dp. No letterSpacing when it is 0: React Native
// on iOS passes any letterSpacing as NSKern, and an explicit 0 turns off the font's kerning (FIDELITY-LOG.md).
const display = (size: number, lh: number, em = 0): TextToken => ({
	fontFamily: fonts.display,
	fontSize: size,
	lineHeight: lh,
	...(em ? { letterSpacing: Math.round(size * em * 100) / 100 } : {}),
});
const mono = (size: number, lh: number): TextToken => ({ fontFamily: fonts.mono, fontSize: size, lineHeight: lh });

/**
 * Text styles. Design-system names match design/COMPONENTS.md §1. The primitive Text component must also apply
 * textDefaults so line boxes match the boards' CSS line boxes (text centred in its line height, no font padding).
 */
export const type = {
	// design system
	// Bricolage Grotesque is wider than the v4 serif, so titles sit about 2 pt under the storyboard's sizes.
	display: display(40, 44, -0.03),
	title: display(26, 32, -0.02),
	sheetTitle: display(20, 26, -0.012),
	heading: display(20, 28, -0.012),
	sectionHeading: display(18, 24, -0.012),
	label: ui(600, 15, 22),
	body: ui(400, 15, 24),
	ui: ui(400, 14, 20),
	small: ui(400, 13, 18),
	caption: ui(500, 12, 16),
	fieldLabel: ui(500, 12, 16),
	eyebrow: ui(600, 12, 16),
	mono: mono(12, 16),
	input: ui(400, 16, 22),
	// mobile storyboard
	rootTitle: display(30, 36, -0.025),
	pageTitle: display(26, 32, -0.02),
	bigNumber: display(36, 40, -0.03), // the dumps' 40/44 numbers: A1, B9, B10, B13, W1
	statNumber: display(32, 36, -0.03),
	rowTitle: ui(500, 16, 24),
	formLabel: ui(500, 13, 18),
	prose: ui(400, 16, 26),
	dockLabel: ui(500, 12, 16),
	topBarTitle: ui(600, 15, 20),
	buttonSm: ui(500, 13, 18),
	buttonMd: ui(500, 14, 20),
	buttonLg: ui(500, 15, 20),
	segment: ui(500, 14, 18),
	keyLine: ui(500, 13, 18),
	textLink: ui(500, 15, 20),
	linkSmall: ui(500, 14, 20),
	bubble: ui(400, 15, 22),
	chip: ui(500, 13, 18),
	monoUi: mono(14, 20),
} as const;
export type TypeToken = keyof typeof type;

/** Apply to every Text: Android drops font padding and centres in the line box; iOS needs no extra padding. */
export const textDefaults = { includeFontPadding: false, textAlignVertical: "center" as const };

export const space = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 20, s6: 24, s8: 32, s12: 48, s16: 64 } as const;

/** Soft, friendly corners (web v5: 6 · 10 · 12 · 14 · 18 · 24). Paper stays square. */
export const radius = {
	xs: 6, // badges, Used chips, issue markers, checkboxes, number tags
	sm: 10, // chips, small buttons, colour swatches, avatars
	md: 12, // fields, buttons, icon buttons, icon tiles, monograms, segment thumbs, send button
	lg: 14, // large buttons, segmented tracks, menus, toasts, list groups, week-strip day
	xl: 18, // cards, hero cards, composer, bubbles, 56 dp avatars, board cards, B5 photo
	dialog: 24, // dialogs, record button
	sheetTop: 24,
	paper: 2, // pages and page thumbnails stay square paper (document thumbnails 3)
	full: 999, // switches, dots, radios, dock badges
} as const;

export const layout = {
	frameWidth: 390,
	frameHeight: 844,
	safeTop: 47, // storyboard frame; on device use real safe-area insets
	safeBottom: 34,
	screenMargin: 24,
	topBar: 56,
	dock: 64,
	listRowMin: 64,
	iconTile: 40,
	listThumbWidth: 36,
	listThumbHeight: 50,
	sectionGapTop: 32,
	sectionGapTopFirst: 20,
	heroPadding: 24,
	rootTitleCollapseAfter: 40,
	dockLargeText: 80, // the dock past 150% text size (Reach board)
} as const;

/**
 * Hit areas (Reach board, COMPONENTS.md §0.1). Every control answers to at least this square; a smaller drawing
 * extends its hit area evenly (hitSlop) and never overlaps a neighbour's. Use hit() rather than these numbers.
 */
export const hitTarget = { ios: 44, android: 48 } as const;

/** Motion tokens (boards/Motion.png, design/MOTION.md). Durations in ms; exits take 70% of the entry. */
export const motion = {
	d1: 120,
	d2: 200,
	d3: 320,
	/** Tab fade-through: outgoing content fades out over this, then the incoming fades up over d2. */
	fadeThroughOut: 140,
	exitFactor: 0.7,
	curves: {
		ease: [0.2, 0.8, 0.2, 1],
		easeInOutStrong: [0.77, 0, 0.175, 1],
		easeOutStrong: [0.23, 1, 0.32, 1],
		easeDrawer: [0.32, 0.72, 0, 1],
	},
	pressScale: 0.97,
	popupStartScale: 0.98,
	popupStartOffset: 4,
	liftScale: 1.02, // rows and sections lifted to reorder
	liftScaleCard: 1.02, // J2 board cards: also rotate −2° and gain sh3 + a 2 dp accent ring (as drawn)
	liftRotateCard: -2,
	fadeUp: 6, // content and results fading up
	fadeUpFirstRun: 8, // T2 first appearance, toasts
	pushParallax: 0.3, // the covered screen shifts 30% of the width
	sheetDismissFraction: 0.25,
	sheetDismissVelocity: 1000, // dp/s downward
	swipeCommitFraction: 0.4,
	workingLabelStep: 2200,
	toastPlain: 5000, // paused while touched or focused; screen readers and longer system timeouts extend it
	toastWithAction: 8000,
	shake: { distance: 4, cycles: 2 }, // A2 failure; A3 uses one cycle
	stagger: { welcome: 80, firstRun: 60, checklist: 60, insightBars: 40 },
	pinch: { min: 0.6, max: 3, doubleTap: 2 },
	autoScrollEdge: 0.08, // reorder auto-scroll only from the outer 8% of a list
	spinnerRevolution: 1000,
	/** Paper confetti for an offer or an accepted offer (web celebrate()): one burst, then gone. Off under reduced motion. */
	confetti: { duration: 1500, pieces: 48, spread: 260, rise: 520, gravity: 1100 },
} as const;
export const exit = (ms: number) => Math.round(ms * motion.exitFactor);

/**
 * Haptic vocabulary (boards/Motion.png). iOS: expo-haptics selection/impact/notification. Android:
 * Haptics.performAndroidHapticsAsync(AndroidHaptics.<name>) (the haptic engine, no VIBRATE permission), never
 * impactAsync (that one is a Vibrator simulation on Android). `minApi` is the Android API level the constant needs;
 * below it use `fallback`. Implemented in reference/motion.tsx → the app's src/ui/motion.tsx.
 */
export const haptics = {
	selection: { ios: "selection", android: "Segment_Tick", minApi: 34, fallback: "Clock_Tick" },
	toggleOn: { ios: "impactLight", android: "Toggle_On", minApi: 34, fallback: "Context_Click" },
	toggleOff: { ios: "impactLight", android: "Toggle_Off", minApi: 34, fallback: "Context_Click" },
	light: { ios: "impactLight", android: "Context_Click", minApi: 23, fallback: "Context_Click" },
	medium: { ios: "impactMedium", android: "Drag_Start", minApi: 34, fallback: "Long_Press" },
	rigid: { ios: "impactRigid", android: "Gesture_End", minApi: 30, fallback: "Virtual_Key" },
	soft: { ios: "impactSoft", android: "Gesture_Start", minApi: 30, fallback: "Keyboard_Tap" },
	success: { ios: "notifySuccess", android: "Confirm", minApi: 30, fallback: "Virtual_Key" },
	warning: { ios: "notifyWarning", android: "Long_Press", minApi: 23, fallback: "Long_Press" },
	error: { ios: "notifyError", android: "Reject", minApi: 30, fallback: "Long_Press" },
} as const;
export type HapticToken = keyof typeof haptics;

import { Text as RNText, View } from "react-native";
import Svg, { Circle, Defs, G, Mask, Rect } from "react-native-svg";
// lol's signature (web: apps/web/src/components/art/stamp.tsx): a postage stamp. Employers wear one in their own ink,
// because every application is something you post into the world. Decorative: the row beside it names the employer.
import { STAMP_LETTERING, stampInk } from "@reactive-resume/utils/stamp";
import { useTheme } from "./theme";
import { fonts, textDefaults } from "./tokens";

// Perforations: nine bites per side on a 100 × 100 grid, as on the web.
const HOLES = Array.from({ length: 9 }, (_, index) => 4 + index * 11.5);

/** The perforated sheet, drawn twice: once a hair lower in the art shadow, once in paper. */
function Sheet({ fill, dy = 0 }: { fill: string; dy?: number }) {
	return <Rect x="4" y={4 + dy} width="92" height="92" fill={fill} mask="url(#perf)" />;
}

export function Stamp({
	seed,
	letters,
	size = 40,
	tilt = false,
}: {
	/** What the stamp is for (an employer's name): picks the ink, the same one the web uses. */
	seed: string;
	/** What is printed on it, usually a monogram. */
	letters: string;
	size?: number | undefined;
	/** Tilted a little, as if stuck on by hand. */
	tilt?: boolean | undefined;
}) {
	const { colors } = useTheme();
	const fontSize = Math.max(10, Math.round(size * 0.3));
	return (
		<View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			pointerEvents="none"
			style={[
				{ width: size, height: size, alignItems: "center", justifyContent: "center" },
				tilt ? { transform: [{ rotate: "-3deg" }] } : null,
			]}
		>
			<Svg viewBox="0 0 100 100" width={size} height={size} style={{ position: "absolute", top: 0, start: 0 }}>
				<Defs>
					<Mask id="perf" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="101.5">
						<Rect width="100" height="101.5" fill="#FFFFFF" />
						<G fill="#000000">
							{HOLES.flatMap((p) => [
								<Circle key={`t${p}`} cx={p} cy="4" r="4.2" />,
								<Circle key={`b${p}`} cx={p} cy="96" r="4.2" />,
								<Circle key={`l${p}`} cx="4" cy={p} r="4.2" />,
								<Circle key={`r${p}`} cx="96" cy={p} r="4.2" />,
							])}
						</G>
					</Mask>
				</Defs>
				<Sheet fill={colors.artShadow} dy={1.5} />
				<Sheet fill={colors.artPaper} />
				<Rect x="15" y="15" width="70" height="70" rx="5" fill={stampInk(seed)} />
			</Svg>
			<RNText
				allowFontScaling={false}
				style={[
					textDefaults,
					{
						fontFamily: fonts.display,
						fontSize,
						lineHeight: fontSize,
						letterSpacing: Math.round(fontSize * 0.02 * 100) / 100,
						color: STAMP_LETTERING,
					},
				]}
			>
				{letters}
			</RNText>
		</View>
	);
}

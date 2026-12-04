// A watercolour object from the desk (web: apps/web/src/components/art/doodle.tsx), for full empty states only.
// Decorative: hidden from assistive tech, never takes a touch. In the light theme the paper multiplies into the page;
// in the dark theme it draws as is, a little dimmed, as on the web. Static: no idle motion on the phone.
import { Image, View } from "react-native";
import { useThemeName } from "./theme";

/** The web's `-small` files (half the master size), and their intrinsic sizes. Add a name here and to assets/doodles. */
const doodles = {
	curve: { source: require("../../assets/doodles/curve.webp"), size: [800, 634] },
	jar: { source: require("../../assets/doodles/jar.webp"), size: [601, 800] },
	note: { source: require("../../assets/doodles/note.webp"), size: [800, 746] },
	pencil: { source: require("../../assets/doodles/pencil.webp"), size: [755, 800] },
	plane: { source: require("../../assets/doodles/plane.webp"), size: [800, 754] },
} as const;

export type DoodleName = keyof typeof doodles;

export function Doodle({ name, width = 88 }: { name: DoodleName; width?: number | undefined }) {
	const theme = useThemeName();
	const { source, size } = doodles[name];
	const height = Math.round((width * size[1]) / size[0]);
	return (
		<View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			pointerEvents="none"
			style={[{ width, height }, theme === "light" ? { mixBlendMode: "multiply" } : { opacity: 0.92 }]}
		>
			<Image source={source} style={{ width, height }} resizeMode="contain" accessible={false} />
		</View>
	);
}

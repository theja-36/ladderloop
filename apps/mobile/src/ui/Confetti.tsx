// A short burst of paper confetti for the moments that deserve it, an offer or an accepted offer, and nowhere else
// (web: apps/web/src/libs/celebrate.ts). Decoration: nothing waits for it, it never takes a touch, assistive tech never
// sees it, and reduced motion skips it. Pieces are coloured from the art palette, so the burst matches both themes.
import { useEffect, useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { create } from "zustand";
import { linear, useMotionPolicy } from "./motion";
import { useTheme } from "./theme";
import { type ColorToken, motion } from "./tokens";

const PALETTE: readonly ColorToken[] = ["artCoral", "artMarigold", "artLeaf", "artSea", "artSun", "accent"];

const useConfetti = create<{ burst: number; fire: () => void }>((set) => ({
	burst: 0,
	fire: () => set((s) => ({ burst: s.burst + 1 })),
}));

/** Throw one burst over whatever is on screen. */
export function celebrate() {
	useConfetti.getState().fire();
}

type Piece = {
	color: ColorToken;
	width: number;
	height: number;
	round: boolean;
	vx: number;
	vy: number;
	spin: number;
};

function makePieces(): Piece[] {
	const { pieces, spread, rise } = motion.confetti;
	return Array.from({ length: pieces }, (_, index) => {
		const round = Math.random() < 0.25;
		const width = 6 + Math.random() * 6;
		return {
			color: PALETTE[index % PALETTE.length] ?? "accent",
			width,
			height: round ? width : 4 + Math.random() * 4,
			round,
			vx: (Math.random() * 2 - 1) * spread,
			vy: -(0.45 + Math.random() * 0.55) * rise,
			spin: (Math.random() * 2 - 1) * 720,
		};
	});
}

function ConfettiPiece({
	piece,
	progress,
	x,
	y,
}: {
	piece: Piece;
	progress: SharedValue<number>;
	x: number;
	y: number;
}) {
	const { colors } = useTheme();
	const { gravity } = motion.confetti;
	const seconds = motion.confetti.duration / 1000;
	const style = useAnimatedStyle(() => {
		const time = progress.value * seconds;
		return {
			opacity: progress.value < 0.7 ? 1 : (1 - progress.value) / 0.3,
			transform: [
				{ translateX: x + piece.vx * time },
				{ translateY: y + piece.vy * time + 0.5 * gravity * time * time },
				{ rotate: `${piece.spin * time}deg` },
			],
		};
	});
	return (
		<Animated.View
			style={[
				styles.piece,
				{
					width: piece.width,
					height: piece.height,
					marginLeft: -piece.width / 2,
					marginTop: -piece.height / 2,
					borderRadius: piece.round ? piece.width / 2 : 1,
					backgroundColor: colors[piece.color],
				},
				style,
			]}
		/>
	);
}

function Burst({ id }: { id: number }) {
	const { width, height } = useWindowDimensions();
	const progress = useSharedValue(0);
	// One set of pieces per burst.
	// eslint-disable-next-line react-hooks/exhaustive-deps -- `id` is the burst: a new one rolls new pieces
	const pieces = useMemo(makePieces, [id]);
	useEffect(() => {
		progress.value = 0;
		progress.value = withTiming(1, linear(motion.confetti.duration));
	}, [id, progress]);
	return (
		<>
			{pieces.map((piece, index) => (
				<ConfettiPiece key={index} piece={piece} progress={progress} x={width / 2} y={height / 3} />
			))}
		</>
	);
}

/** Mounted once at the root, above the screens and below nothing that takes touches. */
export function ConfettiHost() {
	const burst = useConfetti((s) => s.burst);
	const { reduced } = useMotionPolicy();
	if (burst === 0 || reduced) return null;
	return (
		<View
			pointerEvents="none"
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			style={StyleSheet.absoluteFill}
		>
			<Burst key={burst} id={burst} />
		</View>
	);
}

const styles = StyleSheet.create({ piece: { position: "absolute", top: 0, left: 0 } });

import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from './BrandText';
import { shadow } from '../pawfolio';
import { Palette, useStyles } from '../theme';

const BODY_ASPECT = 190 / 184;

// Normalized coordinates of the waving paw relative to paw-hedgehog-body.png (184x190)
const PAW_LAYOUT = {
  left: 36 / 184,
  top: 120 / 190,
  width: 26 / 184,
  height: 32 / 190,
};

const IDLE_SHOW_DELAY_MS = 3800;
const BUBBLE_VISIBLE_MS = 5200;
const BUBBLE_REPEAT_IDLE_MS = 12000;

export type PawAssistantProps = {
  onPress: () => void;
  /** Increment whenever the user taps or scrolls to hide the bubble while active. */
  interactionTick?: number;
  /** True while the user is actively scrolling the screen. */
  isInteracting?: boolean;
};

// "Paw" - friendly 3D hedgehog AI assistant with smooth walking,
// gentle hand-waving, and a compact auto-hiding thought bubble above it.
export function PawAssistant({
  onPress,
  interactionTick = 0,
  isInteracting = false,
}: PawAssistantProps) {
  const styles = useStyles(makeStyles);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // Slightly larger, charming responsive sizing across Android & iOS
  const isCompactScreen = screenWidth < 380 || screenHeight < 760 || Platform.OS === 'android';
  const charWidth = isCompactScreen ? 56 : screenWidth >= 430 ? 66 : 62;
  const charHeight = Math.round(charWidth * BODY_ASPECT);
  const walkDistance = isCompactScreen ? -12 : -18;

  // Animation values (all native-driver compatible for 60fps smoothness)
  const breathe = useRef(new Animated.Value(0)).current;
  const walkX = useRef(new Animated.Value(0)).current;
  const walkStepY = useRef(new Animated.Value(0)).current;
  const walkTilt = useRef(new Animated.Value(0)).current;
  const waveLift = useRef(new Animated.Value(0)).current;
  const waveAngle = useRef(new Animated.Value(0)).current;
  const bubbleAnim = useRef(new Animated.Value(0)).current;

  const [bubbleShown, setBubbleShown] = useState(false);
  const isAtLeftRef = useRef(false);
  const waveRunningRef = useRef(false);

  // Smooth, friendly hand-wave gesture
  const triggerWave = useRef(() => {
    if (waveRunningRef.current) return;
    waveRunningRef.current = true;

    Animated.sequence([
      Animated.parallel([
        Animated.timing(waveLift, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(waveAngle, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(waveAngle, {
        toValue: 0.45,
        duration: 240,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(waveAngle, {
        toValue: 1,
        duration: 240,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(waveAngle, {
        toValue: 0.5,
        duration: 240,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(waveAngle, {
        toValue: 0.95,
        duration: 230,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(waveLift, {
          toValue: 0,
          duration: 320,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(waveAngle, {
          toValue: 0,
          duration: 320,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      waveRunningRef.current = false;
    });
  }).current;

  // 1. Calm idle breathing animation (subtle, no shaking or jitter)
  useEffect(() => {
    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    breatheLoop.start();
    return () => breatheLoop.stop();
  }, [breathe]);

  // 2. Periodic gentle stroll inside the bottom-right safe corner
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const runStroll = () => {
      if (!active) return;

      const movingLeft = !isAtLeftRef.current;
      const targetX = movingLeft ? walkDistance : 0;
      const stepCount = 4;
      const stepDuration = 340;

      const stepAnimations: Animated.CompositeAnimation[] = [];
      for (let i = 0; i < stepCount; i++) {
        const tiltDir = i % 2 === 0 ? -1 : 1;
        stepAnimations.push(
          Animated.parallel([
            Animated.sequence([
              Animated.timing(walkStepY, {
                toValue: 1,
                duration: stepDuration * 0.5,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(walkStepY, {
                toValue: 0,
                duration: stepDuration * 0.5,
                easing: Easing.in(Easing.quad),
                useNativeDriver: true,
              }),
            ]),
            Animated.timing(walkTilt, {
              toValue: tiltDir,
              duration: stepDuration,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ])
        );
      }

      Animated.parallel([
        Animated.timing(walkX, {
          toValue: targetX,
          duration: stepCount * stepDuration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          ...stepAnimations,
          Animated.timing(walkTilt, {
            toValue: 0,
            duration: 240,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]).start(({ finished }) => {
        if (!active || !finished) return;
        isAtLeftRef.current = movingLeft;
        triggerWave();
        timer = setTimeout(runStroll, 11000);
      });
    };

    timer = setTimeout(runStroll, 6500);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [walkDistance, walkStepY, walkTilt, walkX, triggerWave]);

  // 3. Auto-hiding thought bubble: disappears on user interaction, reappears after idle delay
  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const animateBubble = (visible: boolean) => {
      setBubbleShown(visible);
      Animated.timing(bubbleAnim, {
        toValue: visible ? 1 : 0,
        duration: visible ? 280 : 180,
        easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    };

    animateBubble(false);

    if (isInteracting) {
      return () => {
        cancelled = true;
      };
    }

    const scheduleShow = (delayMs: number) => {
      showTimer = setTimeout(() => {
        if (cancelled) return;
        animateBubble(true);
        triggerWave();

        hideTimer = setTimeout(() => {
          if (cancelled) return;
          animateBubble(false);
          scheduleShow(BUBBLE_REPEAT_IDLE_MS);
        }, BUBBLE_VISIBLE_MS);
      }, delayMs);
    };

    scheduleShow(IDLE_SHOW_DELAY_MS);

    return () => {
      cancelled = true;
      if (showTimer) clearTimeout(showTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [interactionTick, isInteracting, bubbleAnim, triggerWave]);

  const handlePress = () => {
    triggerWave();
    onPress();
  };

  const breatheScaleY = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.022],
  });
  const stepTranslateY = walkStepY.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3.5],
  });
  const bodyRotate = walkTilt.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-3.2deg', '0deg', '3.2deg'],
  });
  const shadowScaleX = walkStepY.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.86],
  });

  const pawTranslateX = waveLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -charWidth * 0.06],
  });
  const pawTranslateY = waveLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -charHeight * 0.08],
  });
  const pawRotate = waveAngle.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '74deg'],
  });

  // Compact thought-bubble pop-up animation above the hedgehog
  const bubbleTranslateY = bubbleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });
  const bubbleScale = bubbleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1],
  });

  return (
    <View style={styles.anchor} pointerEvents="box-none">
      <Animated.View
        pointerEvents="box-none"
        style={[styles.column, { transform: [{ translateX: walkX }] }]}
      >
        {/* Compact auto-hiding thought bubble positioned neatly above the hedgehog */}
        <Animated.View
          pointerEvents={bubbleShown ? 'auto' : 'none'}
          style={[
            styles.bubbleWrap,
            {
              opacity: bubbleAnim,
              transform: [{ translateY: bubbleTranslateY }, { scale: bubbleScale }],
            },
          ]}
        >
          <Pressable
            style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}
            onPress={handlePress}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Ask Paw"
          >
            <Text style={styles.bubbleText} numberOfLines={1}>
              Need help?
            </Text>
          </Pressable>
          <View style={styles.trail}>
            <View style={styles.trailBig} />
            <View style={styles.trailSmall} />
          </View>
        </Animated.View>

        {/* Slightly larger, friendly animated 3D hedgehog character */}
        <Pressable
          onPress={handlePress}
          style={({ pressed }) => [styles.charButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Ask Paw assistant"
          hitSlop={6}
        >
          <Animated.View
            style={[
              styles.charStage,
              {
                width: charWidth,
                height: charHeight,
                transform: [
                  { translateY: stepTranslateY },
                  { rotate: bodyRotate },
                  { scaleY: breatheScaleY },
                ],
              },
            ]}
          >
            <Image
              source={require('../assets/paw-hedgehog-body.png')}
              resizeMode="contain"
              style={{ width: charWidth, height: charHeight }}
            />
            <Animated.Image
              source={require('../assets/paw-hedgehog-hand.png')}
              resizeMode="contain"
              style={[
                styles.paw,
                {
                  left: charWidth * PAW_LAYOUT.left,
                  top: charHeight * PAW_LAYOUT.top,
                  width: charWidth * PAW_LAYOUT.width,
                  height: charHeight * PAW_LAYOUT.height,
                  transform: [
                    { translateX: pawTranslateX },
                    { translateY: pawTranslateY },
                    { rotate: pawRotate },
                  ],
                },
              ]}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.ground,
              {
                width: Math.round(charWidth * 0.64),
                transform: [{ scaleX: shadowScaleX }],
              },
            ]}
          />
          {/* Always-visible name tag, so it is clear the hedgehog is a button even when the bubble is hidden. */}
          <View style={styles.tag}>
            <Text style={styles.tagText}>Ask Paw</Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: 14,
    bottom: 10,
    zIndex: 20,
    elevation: 12,
  },
  column: {
    alignItems: 'center',
  },
  bubbleWrap: {
    alignItems: 'center',
    marginBottom: 2,
  },
  bubble: {
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  bubbleText: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 11.5,
    letterSpacing: 0.1,
  },
  trail: {
    alignItems: 'center',
    marginTop: 2,
  },
  trailBig: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  trailSmall: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    marginTop: 2,
  },
  charButton: {
    alignItems: 'center',
  },
  charStage: {
    position: 'relative',
  },
  paw: {
    position: 'absolute',
  },
  ground: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.groundShadow,
    marginTop: 1,
  },
  tag: {
    marginTop: 3,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  tagText: {
    color: colors.onPrimary,
    fontWeight: '800',
    fontSize: 11,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
});

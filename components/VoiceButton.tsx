import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSettingsStore } from '../store/settingsStore';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface VoiceButtonProps {
  isListening: boolean;
  onPress: () => void;
  label?: string;
}

export default function VoiceButton({
  isListening,
  onPress,
  label = 'Tap to speak',
}: VoiceButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const pulseLoop = useRef<Animated.CompositeAnimation | null>(null);

  const springTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      stiffness: 420,
      damping: 26,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    let active = true;

    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!active) return;

      pulseLoop.current?.stop();
      if (isListening && !reduced) {
        pulse.setValue(0.97);
        pulseLoop.current = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, {
              toValue: 1.06,
              duration: 850,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(pulse, {
              toValue: 0.97,
              duration: 850,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ])
        );
        pulseLoop.current.start();
      } else {
        pulse.setValue(1);
      }
    });

    return () => {
      active = false;
      pulseLoop.current?.stop();
    };
  }, [isListening, pulse]);

  const onPressIn = () => {
    if (useSettingsStore.getState().haptics) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    springTo(0.95);
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={() => springTo(1)}
      style={[
        styles.button,
        isListening && styles.buttonListening,
        { transform: [{ scale: Animated.multiply(scale, pulse) }] },
      ]}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={
        isListening ? 'Listening, tap to stop' : 'Voice input, tap to speak your destination'
      }
      accessibilityHint="Activates speech recognition"
    >
      <View style={styles.inner}>
        <Svg width={64} height={64} viewBox="0 0 24 24" fill="none">
          <Rect x={9} y={3} width={6} height={11} rx={3} fill="#fff" />
          <Path
            d="M5.5 11a6.5 6.5 0 0 0 13 0"
            stroke="#fff"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Path d="M12 17.5V21" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />
          <Path d="M8.5 21h7" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />
        </Svg>
        <Text style={styles.label}>{isListening ? 'Listening...' : label}</Text>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#0A84FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 8,
  },
  buttonListening: {
    backgroundColor: '#FF453A',
  },
  inner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: '#fff',
    fontSize: 19,
    marginTop: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});

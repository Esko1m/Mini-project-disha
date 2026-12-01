import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';

interface InstructionBannerProps {
  instruction: string;
  distanceRemaining?: number;
  floor?: number;
}

export default function InstructionBanner({
  instruction,
  distanceRemaining,
  floor,
}: InstructionBannerProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    let active = true;

    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!active) return;

      opacity.setValue(0);
      translateY.setValue(reduced ? 0 : 10);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: reduced ? 120 : 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          stiffness: 340,
          damping: 28,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    });

    return () => {
      active = false;
    };
  }, [instruction, opacity, translateY]);

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity, transform: [{ translateY }] },
      ]}
      accessible={true}
      accessibilityLiveRegion="assertive"
      accessibilityLabel={instruction}
    >
      <Text style={styles.instruction} numberOfLines={3}>
        {instruction || 'Calculating route...'}
      </Text>
      <View style={styles.metaRow}>
        {typeof distanceRemaining === 'number' && (
          <Text style={styles.meta}>Distance remaining: {distanceRemaining.toFixed(0)} m</Text>
        )}
        {typeof floor === 'number' && <Text style={styles.meta}>Floor: {floor}</Text>}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1C1C1E',
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    padding: 18,
    borderRadius: 22,
    marginHorizontal: 16,
    marginVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 6,
  },
  instruction: {
    color: '#F2F2F7',
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 30,
    letterSpacing: 0.1,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  meta: {
    color: '#AEAEB2',
    fontSize: 15,
    fontWeight: '500',
  },
});

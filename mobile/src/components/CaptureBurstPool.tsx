import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Animated, Easing } from 'react-native';

const BURST_SLOTS = 3;
const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export interface CaptureBurstHandle {
  trigger: (x: number, y: number) => void;
  reset: () => void;
}

const CaptureBurstSlot = React.memo(function CaptureBurstSlot({
  cellPx,
  t,
  x,
  y,
}: {
  cellPx: number;
  t: Animated.Value;
  x: Animated.Value;
  y: Animated.Value;
}) {
  const coreSize = Math.round(cellPx * 1.18);
  const ringSize = Math.round(cellPx * 1.32);
  const rayLen = Math.round(cellPx * 0.42);
  const rayThick = Math.max(2.5, Math.round(cellPx * 0.12));
  const maxDist = Math.round(cellPx * 1.16);

  const coreScale = useMemo(() => t.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0.22, 1.32, 1.85] }), [t]);
  const coreOp = useMemo(() => t.interpolate({ inputRange: [0, 0.12, 0.52, 1], outputRange: [0, 0.92, 0.36, 0] }), [t]);
  const ringScale = useMemo(() => t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.35] }), [t]);
  const ringOp = useMemo(() => t.interpolate({ inputRange: [0, 0.1, 0.65, 1], outputRange: [0, 0.95, 0.38, 0] }), [t]);
  const rayDist = useMemo(() => t.interpolate({ inputRange: [0, 1], outputRange: [cellPx * 0.12, maxDist] }), [t, cellPx, maxDist]);
  const rayOp = useMemo(() => t.interpolate({ inputRange: [0, 0.1, 0.72, 1], outputRange: [0, 1, 0.42, 0] }), [t]);
  const rayScaleX = useMemo(() => t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.65, 1.25, 0.4] }), [t]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        zIndex: 82,
        transform: [{ translateX: x }, { translateY: y }],
      }}>
      {/* Soft warm-white flash core */}
      <Animated.View
        style={{
          position: 'absolute',
          left: -coreSize / 2,
          top: -coreSize / 2,
          width: coreSize,
          height: coreSize,
          borderRadius: coreSize / 2,
          backgroundColor: '#FFFDF0',
          opacity: coreOp,
          transform: [{ scale: coreScale }],
        }}
      />
      {/* Crisp golden shockwave ring */}
      <Animated.View
        style={{
          position: 'absolute',
          left: -ringSize / 2,
          top: -ringSize / 2,
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          borderWidth: 2.5,
          borderColor: '#FFE47A',
          opacity: ringOp,
          transform: [{ scale: ringScale }],
        }}
      />
      {/* 8 pure-GPU radial light streaks */}
      {BURST_ANGLES.map((deg, idx) => (
        <Animated.View
          key={deg}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            transform: [{ rotate: `${deg}deg` }],
          }}>
          <Animated.View
            style={{
              position: 'absolute',
              left: -rayLen / 2,
              top: -rayThick / 2,
              width: rayLen,
              height: rayThick,
              borderRadius: rayThick,
              backgroundColor: idx % 2 === 0 ? '#FFF7C2' : '#FFD43B',
              opacity: rayOp,
              transform: [{ translateX: rayDist }, { scaleX: rayScaleX }],
            }}
          />
        </Animated.View>
      ))}
    </Animated.View>
  );
});

/**
 * Persistent 3-slot pure-GPU light burst pool for pawn captures.
 * Zero images, zero React re-renders on trigger, zero mount/unmount stutter.
 */
export const CaptureBurstPool = React.memo(
  forwardRef<CaptureBurstHandle, { cellPx: number }>(function CaptureBurstPool({ cellPx }, ref) {
    const slots = useRef(
      Array.from({ length: BURST_SLOTS }, () => ({
        t: new Animated.Value(0),
        x: new Animated.Value(-999),
        y: new Animated.Value(-999),
        anim: null as Animated.CompositeAnimation | null,
      })),
    ).current;
    const cursorRef = useRef(0);

    useEffect(() => {
      return () => {
        slots.forEach(s => s.anim?.stop());
      };
    }, [slots]);

    useImperativeHandle(
      ref,
      () => ({
        trigger: (px: number, py: number) => {
          const s = slots[cursorRef.current % BURST_SLOTS];
          cursorRef.current += 1;
          s.anim?.stop();
          s.x.setValue(px);
          s.y.setValue(py);
          s.t.setValue(0);
          const anim = Animated.timing(s.t, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            isInteraction: false,
            useNativeDriver: true,
          });
          s.anim = anim;
          anim.start(() => {
            if (s.anim === anim) {
              s.anim = null;
            }
          });
        },
        reset: () => {
          slots.forEach(s => {
            s.anim?.stop();
            s.anim = null;
            s.t.setValue(0);
            s.x.setValue(-999);
            s.y.setValue(-999);
          });
        },
      }),
      [slots],
    );

    return (
      <>
        {slots.map((s, idx) => (
          <CaptureBurstSlot key={idx} cellPx={cellPx} t={s.t} x={s.x} y={s.y} />
        ))}
      </>
    );
  }),
);

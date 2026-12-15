import React, { useRef, useState } from 'react';

interface VirtualThumbstickProps {
  onChange: (x: number, y: number) => void;
}

export const VirtualThumbstick: React.FC<VirtualThumbstickProps> = ({ onChange }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxRadius = 42;
  const deadzone = 0.12;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setKnob({ x: kx, y: ky });

    const norm = clamped / maxRadius;
    if (norm < deadzone) {
      onChange(0, 0);
    } else {
      onChange((kx / maxRadius), (ky / maxRadius));
    }
  };

  const reset = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={padRef}
      role="slider"
      aria-label="360 Degree Movement Thumbstick"
      aria-valuetext={`${Math.round(knob.x)}, ${Math.round(knob.y)}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        setActive(true);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        reset();
      }}
      className={`relative w-[132px] h-[132px] rounded-full touch-none select-none flex items-center justify-center border-2 transition-colors ${
        active
          ? 'bg-[#0e121e]/85 border-amber-400/75'
          : 'bg-[#0e121e]/65 border-amber-500/35'
      }`}
    >
      {/* Inner Compass Ring */}
      <div className="w-[74px] h-[74px] rounded-full border border-stone-700/70 pointer-events-none" />

      {/* Floating Analog Thumb Puck */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className={`absolute w-[52px] h-[52px] rounded-full pointer-events-none border-2 shadow-lg transition-transform duration-75 ${
          active
            ? 'bg-amber-400/90 border-amber-200'
            : 'bg-amber-500/65 border-amber-300/70'
        }`}
      />
    </div>
  );
};

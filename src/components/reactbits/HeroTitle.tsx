import BlurText from './BlurText/BlurText';

// Each letter of "Balls" drops in from above and bounces twice before it settles, like
// a ball landing. Custom keyframes replace BlurText's default blur filter (the YBZ
// system has no blur effects), so only position and opacity move. A deliberate,
// hero-only exception to the 300ms motion rule; it plays once per first visit.
const FROM = { opacity: 0, y: -56 };
const TO = [
  { opacity: 1, y: 0 },
  { opacity: 1, y: -16 },
  { opacity: 1, y: 0 },
  { opacity: 1, y: -5 },
  { opacity: 1, y: 0 },
];
const EASE = ['easeIn', 'easeOut', 'easeIn', 'easeOut', 'easeIn'] as const;

/**
 * The hero title's React Bits piece. Loaded lazily (it pulls in motion); Onboarding
 * shows a same-size static title until then and under reduced motion. Colour is
 * currentColor (text-primary), so it follows the theme with no JavaScript.
 */
export default function HeroTitle({ text }: { text: string }) {
  return (
    <BlurText
      text={text}
      animateBy="letters"
      trigger="load"
      delay={90}
      stepDuration={0.17}
      animationFrom={FROM}
      animationTo={TO}
      easing={[...EASE]}
      className="text-headline leading-tight text-text-primary"
    />
  );
}

import CountUp from './CountUp/CountUp';

/**
 * The main screen's React Bits piece: the top bar's live numbers (ball count, FPS)
 * glide to each new value with React Bits' CountUp instead of jumping. It counts up
 * from 0 on load, then tweens from the shown value whenever the stats update (twice a
 * second), so the tween stays under that interval. A deliberate exception to the
 * 300ms motion rule, limited to these two numbers. Colour comes from the surrounding
 * text (currentColor), so it follows the theme. Loaded lazily (motion); HeaderStat
 * shows the plain number until then and under reduced motion.
 */
export default function StatCount({ value }: { value: number }) {
  return <CountUp from={0} to={value} duration={0.45} trigger="load" easing="easeOut" />;
}

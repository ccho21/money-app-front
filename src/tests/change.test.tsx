import { render, screen } from '@testing-library/react';
import { Change } from '@/components/Change';

test.each([
  [1250, 'lucide-trending-up', '더 씀'],
  [-1250, 'lucide-trending-down', '덜 씀'],
  [0, 'lucide-equal', '똑같음'],
])('%i cents is told by an icon, and in words only to a screen reader', (cents, icon, words) => {
  const { container } = render(<Change cents={cents} />);
  expect(container.querySelector('svg')).toHaveClass(icon);
  expect(screen.getByText(words)).toHaveClass('sr-only');
  expect(container).toHaveTextContent(cents ? `$12.50${words}` : `$0.00${words}`);
});

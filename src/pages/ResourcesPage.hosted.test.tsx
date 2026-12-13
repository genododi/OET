import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// The hosted website and the iPhone app (https://genododi.github.io) cannot reach the
// Mac's loopback gateway, so private originals must not link to it there.
vi.mock('../lib/localSourceGateway', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/localSourceGateway')>()),
  canConnectLocalSource: () => false,
}));

const { ResourcesPage } = await import('./ResourcesPage');

describe('private source index on the hosted site and iPhone app', () => {
  it('marks private originals as Mac-only instead of linking to the Mac gateway', () => {
    render(<ResourcesPage />);
    fireEvent.click(screen.getByRole('button', { name: /Private source index \([\d,]+\)/ }));
    fireEvent.change(screen.getByLabelText('Search private source index'), {
      target: { value: 'OfficialGuidetoOETKaplanTestPrep' },
    });

    const grid = screen.getByTestId('private-source-grid');
    expect(within(grid).queryByRole('link', { name: 'Open local file' })).not.toBeInTheDocument();
    expect(within(grid).getAllByText('Mac app only')[0]).toHaveAttribute('aria-disabled', 'true');
    expect(grid.querySelector('a[href*="127.0.0.1"]')).toBeNull();
    expect(screen.getByText(/stay on your Mac and are never uploaded/)).toBeInTheDocument();
  });
});

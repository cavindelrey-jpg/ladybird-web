import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders the title and optional description', () => {
    render(<EmptyState title="Nothing here" description="Come back later" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Come back later')).toBeInTheDocument();
  });

  it('omits the description when none is given', () => {
    render(<EmptyState title="Nothing here" />);
    expect(screen.queryByText('Come back later')).not.toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrackPlayer } from './TrackPlayer';

describe('TrackPlayer', () => {
  it('shows the official Deezer player for a Deezer id', () => {
    render(<TrackPlayer embeds={[{ provider: 'deezer', id: '3135556' }]} title="Smoke" />);
    const frame = screen.getByTitle('Deezer player: Smoke');
    expect(frame).toHaveAttribute('src', 'https://widget.deezer.com/widget/auto/track/3135556');
    expect(screen.getByRole('link', { name: 'Open on Deezer' })).toHaveAttribute(
      'href',
      'https://www.deezer.com/track/3135556',
    );
  });

  it('uses Spotify when Deezer is not available', () => {
    render(
      <TrackPlayer embeds={[{ provider: 'spotify', id: '4uLU6hMCjMI75M1A2tKUQC' }]} title="X" />,
    );
    expect(screen.getByTitle('Spotify player: X')).toHaveAttribute(
      'src',
      'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
    );
  });

  it('never puts an unchecked id into a URL', () => {
    render(
      <TrackPlayer
        embeds={[
          { provider: 'deezer', id: '1/../../evil' },
          { provider: 'spotify', id: 'mock-spotify-1' },
        ]}
        title="X"
      />,
    );
    expect(screen.queryByTitle(/player/)).toBeNull();
    expect(screen.getByText(/No official player is linked/)).toBeInTheDocument();
  });

  it('explains when there is no player', () => {
    render(<TrackPlayer embeds={[]} title="X" />);
    expect(screen.getByText(/cannot be played here/)).toBeInTheDocument();
  });
});

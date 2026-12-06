import type { Embed } from '@/api/types';

/** Official embedded players. The ids come from the API; they are checked before they go into a URL. */
const PLAYERS = {
  deezer: {
    label: 'Deezer',
    valid: /^\d{1,12}$/,
    src: (id: string) => `https://widget.deezer.com/widget/auto/track/${id}`,
    page: (id: string) => `https://www.deezer.com/track/${id}`,
    height: 150,
  },
  spotify: {
    label: 'Spotify',
    valid: /^[A-Za-z0-9]{22}$/,
    src: (id: string) => `https://open.spotify.com/embed/track/${id}`,
    page: (id: string) => `https://open.spotify.com/track/${id}`,
    height: 152,
  },
} as const;

export function TrackPlayer({ embeds, title }: { embeds: Embed[]; title: string }) {
  const usable = embeds.find((e) => PLAYERS[e.provider].valid.test(e.id));
  if (!usable) {
    return (
      <p className="player-empty muted">
        No official player is linked to this track yet, so it cannot be played here.
      </p>
    );
  }
  const player = PLAYERS[usable.provider];
  return (
    <div className="player">
      <iframe
        className="player-frame"
        title={`${player.label} player: ${title}`}
        src={player.src(usable.id)}
        height={player.height}
        loading="lazy"
        allow="encrypted-media; clipboard-write"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <p className="player-note muted">
        Played by the official {player.label} player; this app does not host any audio.{' '}
        <a href={player.page(usable.id)} target="_blank" rel="noreferrer noopener">
          Open on {player.label}
        </a>
      </p>
    </div>
  );
}

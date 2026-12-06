import { Link, useParams } from 'react-router-dom';
import { useArtist } from '@/api/queries';
import { statusOf } from '@/api/errors';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui';

export function ArtistPage() {
  const id = Number(useParams().artistId);
  const artist = useArtist(id);

  if (artist.isPending) return <Skeleton lines={6} />;
  if (artist.isError) {
    return statusOf(artist.error) === 404 ? (
      <EmptyState title="Artist not found" />
    ) : (
      <ErrorState error={artist.error} onRetry={() => void artist.refetch()} />
    );
  }
  const a = artist.data;
  const details = [
    a.originCountry ? `from ${a.originCountry}` : null,
    a.formedYear ? `active since ${a.formedYear}` : null,
  ].filter(Boolean);
  return (
    <article className="stack">
      <h1>{a.name}</h1>
      {details.length > 0 && <p className="muted">{details.join(' · ')}</p>}
      {a.genres.length > 0 && (
        <div className="row">
          {a.genres.map((g) => (
            <span key={g} className="tag">
              {g}
            </span>
          ))}
        </div>
      )}
      <section className="stack">
        <h2>About the artist</h2>
        {a.facts.length === 0 ? (
          <p className="muted">No facts with a source are available for this artist yet.</p>
        ) : (
          <ul className="list">
            {a.facts.map((f) => (
              <li key={f.factId} className="card">
                <span className="tag">{f.factType}</span>
                <p>{f.text}</p>
                <a href={f.source.url} target="_blank" rel="noreferrer noopener">
                  Source: {f.source.name}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="stack">
        <h2>Tracks</h2>
        <ul className="list">
          {a.tracks.map((t) => (
            <li key={t.trackId} className="card">
              <Link to={`/tracks/${t.trackId}`}>{t.title}</Link>
              {t.releaseYear ? <span className="muted"> · {t.releaseYear}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

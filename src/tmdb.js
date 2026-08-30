const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';

function token() {
  const value = process.env.TMDB_API_TOKEN;
  if (!value) throw new Error('TMDB_API_TOKEN is missing. Copy .env.example to .env and add your TMDB API Read Access Token.');
  return value;
}

async function tmdb(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token()}`,
      accept: 'application/json'
    }
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`TMDB ${response.status}: ${body.slice(0, 300)}`);
  }

  return response.json();
}

const genreCache = { movie: null, series: null };

async function getGenres(type) {
  if (genreCache[type]) return genreCache[type];
  const media = type === 'series' ? 'tv' : 'movie';
  const data = await tmdb(`/genre/${media}/list`, { language: 'en-GB' });
  genreCache[type] = data.genres || [];
  return genreCache[type];
}

async function externalId(type, tmdbId) {
  const media = type === 'series' ? 'tv' : 'movie';
  const data = await tmdb(`/${media}/${tmdbId}/external_ids`);
  return data.imdb_id || null;
}

async function toMeta(item, type) {
  const imdbId = await externalId(type, item.id).catch(() => null);
  if (!imdbId) return null;

  const name = type === 'series' ? item.name : item.title;
  const date = type === 'series' ? item.first_air_date : item.release_date;

  return {
    id: imdbId,
    type,
    name,
    poster: item.poster_path ? `${IMAGE_BASE}/w500${item.poster_path}` : undefined,
    background: item.backdrop_path ? `${IMAGE_BASE}/original${item.backdrop_path}` : undefined,
    posterShape: 'poster',
    releaseInfo: date ? date.slice(0, 4) : undefined,
    description: item.overview || undefined,
    imdbRating: item.vote_average ? Number(item.vote_average).toFixed(1) : undefined
  };
}

async function mapMetas(results, type, limit = 30) {
  const chosen = (results || []).filter(x => x && x.poster_path).slice(0, limit);
  const metas = await Promise.all(chosen.map(item => toMeta(item, type)));
  return metas.filter(Boolean);
}

function pageFromSkip(skip = 0) {
  // TMDB returns 20 results per page. Stremio skip is an item offset.
  return Math.floor(Number(skip || 0) / 20) + 1;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function getCatalog({ id, type, extra = {} }) {
  const media = type === 'series' ? 'tv' : 'movie';
  const page = pageFromSkip(extra.skip);
  const common = { language: 'en-GB', page, include_adult: false };

  if (extra.genre) {
    const genres = await getGenres(type);
    const genre = genres.find(g => g.name.toLowerCase() === String(extra.genre).toLowerCase());
    if (!genre) return [];

    const dateParams = type === 'series'
      ? { 'first_air_date.lte': today() }
      : { 'primary_release_date.lte': today() };

    const data = await tmdb(`/discover/${media}`, {
      ...common,
      ...dateParams,
      with_genres: genre.id,
      sort_by: 'popularity.desc',
      'vote_count.gte': 50
    });
    return mapMetas(data.results, type);
  }

  switch (id) {
    case 'trending': {
      const data = await tmdb(`/trending/${media}/week`, { language: 'en-GB', page });
      return mapMetas(data.results, type);
    }
    case 'new-releases': {
      const params = type === 'series'
        ? {
            ...common,
            sort_by: 'first_air_date.desc',
            'first_air_date.gte': daysAgo(90),
            'first_air_date.lte': today(),
            'vote_count.gte': 10
          }
        : {
            ...common,
            sort_by: 'primary_release_date.desc',
            'primary_release_date.gte': daysAgo(90),
            'primary_release_date.lte': today(),
            'vote_count.gte': 10
          };
      const data = await tmdb(`/discover/${media}`, params);
      return mapMetas(data.results, type);
    }
    case 'popular': {
      const data = await tmdb(`/${media}/popular`, common);
      return mapMetas(data.results, type);
    }
    case 'top-rated': {
      const data = await tmdb(`/discover/${media}`, {
        ...common,
        sort_by: 'vote_average.desc',
        'vote_count.gte': type === 'movie' ? 1000 : 500,
        ...(type === 'series'
          ? { 'first_air_date.lte': today() }
          : { 'primary_release_date.lte': today() })
      });
      return mapMetas(data.results, type);
    }
    case 'recommended': {
      // V1 recommendations: acclaimed, popular titles with enough votes,
      // biased toward the last several years. Personalisation comes in V2.
      const data = await tmdb(`/discover/${media}`, {
        ...common,
        sort_by: 'vote_average.desc',
        'vote_average.gte': 7.2,
        'vote_count.gte': type === 'movie' ? 700 : 300,
        ...(type === 'series'
          ? { 'first_air_date.gte': daysAgo(365 * 8), 'first_air_date.lte': today() }
          : { 'primary_release_date.gte': daysAgo(365 * 8), 'primary_release_date.lte': today() })
      });
      return mapMetas(data.results, type);
    }
    case 'hidden-gems': {
      const data = await tmdb(`/discover/${media}`, {
        ...common,
        sort_by: 'vote_average.desc',
        'vote_average.gte': 7.0,
        'vote_count.gte': 100,
        'vote_count.lte': 1500,
        ...(type === 'series'
          ? { 'first_air_date.lte': today() }
          : { 'primary_release_date.lte': today() })
      });
      return mapMetas(data.results, type);
    }
    default:
      return [];
  }
}

module.exports = { getCatalog };

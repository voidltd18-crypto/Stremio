const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';

function credential() {
  const raw = process.env.TMDB_API_TOKEN || process.env.TMDB_API_KEY || '';
  const value = String(raw).trim().replace(/^['"]|['"]$/g, '');

  if (!value) {
    throw new Error(
      'TMDB credential missing. Set TMDB_API_TOKEN to either your TMDB API Read Access Token (eyJ...) or your v3 API key.'
    );
  }

  // TMDB Read Access Tokens are JWT-like strings beginning with eyJ.
  // The older v3 API key is a shorter hex/string value and must be sent as api_key.
  return value.startsWith('eyJ')
    ? { mode: 'bearer', value }
    : { mode: 'api_key', value };
}

async function tmdb(path, params = {}) {
  const auth = credential();
  const url = new URL(`${BASE_URL}${path}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const headers = { accept: 'application/json' };
  if (auth.mode === 'bearer') {
    headers.Authorization = `Bearer ${auth.value}`;
  } else {
    url.searchParams.set('api_key', auth.value);
  }

  const response = await fetch(url, { headers });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `TMDB ${response.status} (${auth.mode}) ${path}: ${body.slice(0, 500)}`
    );
  }

  return response.json();
}

const genreCache = { movie: null, series: null };
const externalIdCache = new Map();

async function getGenres(type) {
  if (genreCache[type]) return genreCache[type];
  const media = type === 'series' ? 'tv' : 'movie';
  const data = await tmdb(`/genre/${media}/list`, { language: 'en-GB' });
  genreCache[type] = data.genres || [];
  return genreCache[type];
}

async function externalId(type, tmdbId) {
  const key = `${type}:${tmdbId}`;
  if (externalIdCache.has(key)) return externalIdCache.get(key);

  const media = type === 'series' ? 'tv' : 'movie';
  const data = await tmdb(`/${media}/${tmdbId}/external_ids`);
  const imdbId = data.imdb_id || null;
  externalIdCache.set(key, imdbId);
  return imdbId;
}

async function toMeta(item, type) {
  const imdbId = await externalId(type, item.id).catch((error) => {
    console.warn(`[tmdb external id] ${type}/${item.id}: ${error.message}`);
    return null;
  });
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

async function mapMetas(results, type, limit = 20) {
  const chosen = (results || []).filter(x => x && x.poster_path).slice(0, limit);
  const metas = await Promise.all(chosen.map(item => toMeta(item, type)));
  return metas.filter(Boolean);
}

function pageFromSkip(skip = 0) {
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

async function testConnection() {
  const data = await tmdb('/configuration');
  return Boolean(data && data.images);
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

module.exports = { getCatalog, testConnection };

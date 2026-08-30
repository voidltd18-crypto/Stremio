require('dotenv').config();

const { addonBuilder, serveHTTP } = require('stremio-addon-sdk');
const { getCatalog, testConnection } = require('./tmdb');

const genres = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary',
  'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Mystery',
  'Romance', 'Science Fiction', 'Thriller', 'War', 'Western'
];

const genreExtra = [
  { name: 'genre', options: genres, isRequired: false },
  { name: 'skip', isRequired: false }
];

const skipExtra = [{ name: 'skip', isRequired: false }];

const manifest = {
  id: 'com.stremiohub.discovery',
  version: '1.1.0',
  name: 'Stremio Hub',
  description: 'Organised movie and series discovery: new releases, trending, popular, recommendations, top rated, hidden gems and genres.',
  resources: ['catalog'],
  types: ['movie', 'series'],
  catalogs: [
    { type: 'movie', id: 'new-releases', name: '🆕 New Movie Releases', extra: skipExtra },
    { type: 'series', id: 'new-releases', name: '🆕 New Series', extra: skipExtra },
    { type: 'movie', id: 'trending', name: '🔥 Trending Movies', extra: skipExtra },
    { type: 'series', id: 'trending', name: '🔥 Trending Series', extra: skipExtra },
    { type: 'movie', id: 'recommended', name: '🎯 Recommended Movies', extra: skipExtra },
    { type: 'series', id: 'recommended', name: '🎯 Recommended Series', extra: skipExtra },
    { type: 'movie', id: 'popular', name: '⭐ Popular Movies', extra: skipExtra },
    { type: 'series', id: 'popular', name: '⭐ Popular Series', extra: skipExtra },
    { type: 'movie', id: 'top-rated', name: '🏆 Top Rated Movies', extra: skipExtra },
    { type: 'series', id: 'top-rated', name: '🏆 Top Rated Series', extra: skipExtra },
    { type: 'movie', id: 'hidden-gems', name: '💎 Hidden Gem Movies', extra: skipExtra },
    { type: 'series', id: 'hidden-gems', name: '💎 Hidden Gem Series', extra: skipExtra },
    { type: 'movie', id: 'genres', name: '🎬 Movies by Genre', extra: genreExtra },
    { type: 'series', id: 'genres', name: '📺 Series by Genre', extra: genreExtra }
  ],
  behaviorHints: {
    configurable: false,
    configurationRequired: false
  }
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(async ({ type, id, extra }) => {
  try {
    if (!['movie', 'series'].includes(type)) return { metas: [] };

    const metas = await getCatalog({
      id,
      type,
      extra: extra || {}
    });

    return { metas };
  } catch (error) {
    console.error(`[catalog] ${type}/${id}: ${error.message}`);
    return { metas: [] };
  }
});

const port = Number(process.env.PORT || 7000);
serveHTTP(builder.getInterface(), { port });

console.log(`\nStremio Hub is running.`);
console.log(`Manifest: http://127.0.0.1:${port}/manifest.json`);

testConnection()
  .then(() => console.log('TMDB connection: OK'))
  .catch((error) => console.error(`TMDB connection: FAILED - ${error.message}`));

module.exports = async (req, res) => (await import('../web/server/public-insights.mjs')).handler(req, res);

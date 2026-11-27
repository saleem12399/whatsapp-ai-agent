// Local dev entry only. Vercel uses api/index.js instead.
const app = require("./app.js");

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`whatsapp-ai-agent listening on port ${port}`);
});

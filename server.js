const express = require("express");
const path = require("path");
const api = require("./routes/api");

const app = express();
const PORT = 3456;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/api", api);

app.get("*", (_, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`\n  🛡️  SEOGuard running at http://localhost:${PORT}\n`));

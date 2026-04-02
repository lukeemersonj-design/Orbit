const express = require("express");
const fetch = require("node-fetch");
const path = require("path");

const app = express();
const PORT = 3000;

/* =========================
   STATIC FILES (YOUR HTML)
========================= */
app.use(express.static(path.join(__dirname, "public")));

/* =========================
   BASIC HEADER FIX
========================= */
function cleanHeaders(headers) {
    let newHeaders = {};

    for (let [key, value] of Object.entries(headers)) {
        key = key.toLowerCase();

        // remove stuff that breaks iframe
        if (
            key === "content-security-policy" ||
            key === "x-frame-options" ||
            key === "content-encoding"
        ) continue;

        newHeaders[key] = value;
    }

    return newHeaders;
}

/* =========================
   SCRAMJET ROUTE
========================= */
app.get("/scramjet/:encoded", async (req, res) => {
    try {
        let encoded = req.params.encoded;
        let target = Buffer.from(encoded, "base64").toString("utf-8");

        console.log("Proxying:", target);

        const response = await fetch(target, {
            headers: {
                "User-Agent": "Mozilla/5.0",
            }
        });

        let contentType = response.headers.get("content-type") || "";

        let headers = cleanHeaders(Object.fromEntries(response.headers.entries()));
        res.set(headers);

        // =========================
        // HTML REWRITE (IMPORTANT)
        // =========================
        if (contentType.includes("text/html")) {
            let text = await response.text();

            // rewrite links so navigation stays inside proxy
            text = text.replace(
                /(href|src)=["'](.*?)["']/gi,
                (match, attr, url) => {
                    if (
                        url.startsWith("http") ||
                        url.startsWith("//")
                    ) {
                        let absolute = url.startsWith("//")
                            ? "https:" + url
                            : url;

                        return `${attr}="/scramjet/${Buffer.from(absolute).toString("base64")}"`;
                    }
                    return match;
                }
            );

            res.send(text);
        } else {
            // binary / css / js
            const buffer = await response.buffer();
            res.send(buffer);
        }

    } catch (err) {
        console.error(err);
        res.send("Proxy error: " + err.message);
    }
});

/* =========================
   START SERVER
========================= */
app.listen(PORT, () => {
    console.log("Server running at http://localhost:" + PORT);
});

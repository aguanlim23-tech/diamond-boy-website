
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(500).json({
      error: "Supabase server configuration missing"
    });
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`
  };

  try {
    // GET: Read leaderboard
    if (req.method === "GET") {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?select=username,total_score,total_crystals,games_played&order=total_score.desc&limit=10`,
        { headers }
      );

      const data = await response.json();
      return res.status(response.status).json(data);
    }

    // POST: Submit game result through secure SQL RPC
    if (req.method === "POST") {
      const {
        username,
        score,
        crystals,
        submission_id
      } = req.body || {};

      const validUUID =
        typeof submission_id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submission_id);

      if (
        typeof username !== "string" ||
        !/^@[A-Za-z0-9_]{1,15}$/.test(username) ||
        !Number.isInteger(score) ||
        score < 0 ||
        score > 100000 ||
        !Number.isInteger(crystals) ||
        crystals < 0 ||
        crystals > 10000 ||
        !validUUID
      ) {
        return res.status(400).json({
          error: "Invalid game result or submission ID"
        });
      }

      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/rpc/submit_game_result`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_username: username,
            p_score: score,
            p_crystals: crystals,
            p_submission_id: submission_id
          })
        }
      );

      const data = await response.json();

      return res.status(response.status).json(data);
    }

    return res.status(405).json({
      error: "Method not allowed"
    });

  } catch (error) {
    console.error("Leaderboard API error:", error);

    return res.status(500).json({
      error: "Server error"
    });
  }
}

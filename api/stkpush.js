
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const { phoneNumber, collection } = req.body || {};

    const prices = {
      "Starter Collection": 100,
      "Elite Collection": 200,
      "Ultra HD Collection": 300,
      "Ultimate Bundle": 400
    };

    const amount = prices[collection];

    if (!amount) {
      return res.status(400).json({
        error: "Invalid collection"
      });
    }

    if (!/^254[17]\d{8}$/.test(phoneNumber || "")) {
      return res.status(400).json({
        error: "Enter a valid Kenyan phone number"
      });
    }

    const {
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_PASSKEY,
      MPESA_SHORTCODE,
      MPESA_CALLBACK_URL
    } = process.env;

    if (
      !MPESA_CONSUMER_KEY ||
      !MPESA_CONSUMER_SECRET ||
      !MPESA_PASSKEY ||
      !MPESA_SHORTCODE ||
      !MPESA_CALLBACK_URL
    ) {
      return res.status(500).json({
        error: "M-Pesa environment variables are missing"
      });
    }

    if (!MPESA_CALLBACK_URL.startsWith("https://")) {
      return res.status(500).json({
        error: "A valid HTTPS callback URL is required"
      });
    }

    // Generate an OAuth access token.
    const credentials = Buffer.from(
      `${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`
    ).toString("base64");

    const tokenResponse = await fetch(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization: `Basic ${credentials}`
        }
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("M-Pesa authentication failed");

      return res.status(502).json({
        error: "Could not authenticate with Daraja Sandbox"
      });
    }

    // Generate the Nairobi timestamp.
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());

    const time = Object.fromEntries(
      parts.map(part => [part.type, part.value])
    );

    const timestamp =
      time.year + time.month + time.day +
      time.hour + time.minute + time.second;

    // Generate the STK Push password.
    const password = Buffer.from(
      `${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`
    ).toString("base64");

    // Request the Sandbox STK Push.
    const stkResponse = await fetch(
      "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          BusinessShortCode: MPESA_SHORTCODE,
          Password: password,
          Timestamp: timestamp,
          TransactionType: "CustomerPayBillOnline",
          Amount: amount,
          PartyA: phoneNumber,
          PartyB: MPESA_SHORTCODE,
          PhoneNumber: phoneNumber,
          CallBackURL: MPESA_CALLBACK_URL,
          AccountReference: "WALLSPACE",
          TransactionDesc: collection
        })
      }
    );

    const stkData = await stkResponse.json();

    if (!stkResponse.ok) {
      console.error("STK Push request failed:", stkData);

      return res.status(502).json({
        error: "Daraja Sandbox rejected the STK Push request",
        details: stkData.errorMessage || "Check your Sandbox settings"
      });
    }

    return res.status(200).json(stkData);

  } catch (error) {
    console.error("STK Push error:", error.message);

    return res.status(500).json({
      error: "Payment request failed"
    });
  }
}


export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const callback = req.body?.Body?.stkCallback;

    if (!callback) {
      return res.status(400).json({
        error: "Invalid callback data"
      });
    }

    const {
      ResultCode,
      ResultDesc,
      CheckoutRequestID
    } = callback;

    // Log the basic result for sandbox testing.
    console.log("M-Pesa callback:", {
      ResultCode,
      ResultDesc,
      CheckoutRequestID
    });

    return res.status(200).json({
      Result: "Callback received"
    });

  } catch (error) {
    console.error("Callback error:", error.message);

    return res.status(500).json({
      error: "Callback processing failed"
    });
  }
}

# Illustrative: shows the shape of the call. Replace the placeholders for your project.

curl -X POST "$K9O_BASE_URL/@$K9O_PROJECT/functions/resend_send_email/invoke" \
  -H "Authorization: Bearer $K9O_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "payload": {
    "from": "<sender-address>",
    "to": "<recipient-address>",
    "subject": "Hello",
    "html": "<p>Sent through Resend.</p>"
  }
}'

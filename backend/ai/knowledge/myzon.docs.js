export const MYZON_KNOWLEDGE_DOCS = [
  {
    docId: "myzon-features-overview",
    title: "MyZon Studio Platform Features",
    category: "features",
    source: "MyZon Application Guide — Features",
    content: `MyZon (MyZon Studio) is an e-commerce platform offering curated drops across Smartphones, Electronics & Audio, Sacred Vedic Pooja Samagri, Fashion & Footwear, Home & Kitchen, Beauty & Health, Sports & Outdoors, Toys & Games, and Books & Stationery.
Key application features include:
1. Live Location & Pincode Serviceability: Auto-detects delivery city/pincode or lets users enter a 6-digit Indian pincode for delivery estimation.
2. Passwordless OTP Authentication: Sign in via 6-digit Mobile SMS/WhatsApp OTP or Email OTP in LoginModal.
3. Smart Bag & Wishlist: Add products to Bag (/cart) or Wishlist (/wishlist), adjust quantities, and save items for later.
4. Two-Factor Verified Checkout & Doorstep Delivery OTP: Orders placed in Cart verify the customer's mobile number via 6-digit OTP and generate a 4-digit Secure Doorstep Delivery OTP sent via SMS to authorize physical parcel handover.
5. Real-Time Express Order Tracking: Track orders using Order ID (e.g. MZ-123456) or AWB tracking number on the Track Shipment page (/track-order), including delivery OTP reveal and SMS resend.
6. The Flash Vault & New Drops: Time-limited live countdown deals on /deals and newly added drops on /new-arrivals.
7. MyZon AI Assistant: Floating concierge panel and dedicated /ai page for natural-language product discovery, comparison, cart/wishlist management, order tracking, and support.`,
  },
  {
    docId: "myzon-return-policy",
    title: "MyZon Return & Exchange Policy",
    category: "return_policy",
    source: "MyZon Policies — Return & Exchange",
    content: `MyZon offers a 7-day white-glove doorstep return and exchange window starting from the date of confirmed delivery.
Eligibility rules:
- Order status must be "Delivered" (isDelivered = true). Orders that are still Processing, Shipped, or In Transit cannot be returned until delivered, though eligible unshipped orders may be cancelled.
- Return requests must be submitted within 7 days of the delivery date.
- Items must be unused, undamaged, and returned with original tags, packaging, and accessories.
- Orders that already have an active return request (Requested, Approved, or Completed) cannot submit duplicate return requests.
- To initiate a return, users can confirm a return request through MyZon AI with their Order ID and reason, or contact MyZon Concierge Support.`,
  },
  {
    docId: "myzon-refund-policy",
    title: "MyZon Refund & Cancellation Policy",
    category: "refund_policy",
    source: "MyZon Policies — Refunds & Cancellations",
    content: `Refunds and Cancellations on MyZon:
- Order Cancellation: Orders in "Pending" or "Processing" status (before shipment) are eligible for immediate cancellation. Orders that are already "Shipped", "Delivered", or "Cancelled" cannot be cancelled via self-service; delivered orders may instead use the 7-day return window.
- Prepaid Orders (UPI, Credit/Debit Card, Net Banking): Once a cancellation or returned item is verified and approved, refunds are initiated to the original payment method within 5 to 7 business days.
- Cash on Delivery (COD) Orders: No upfront payment is collected for unshipped COD cancellations. For returned COD deliveries, refunds are processed after pickup verification via bank/UPI payout details provided to support.`,
  },
  {
    docId: "myzon-shipping-policy",
    title: "MyZon Express Shipping & Delivery Policy",
    category: "shipping_policy",
    source: "MyZon Policies — Shipping & Delivery",
    content: `Shipping & Delivery on MyZon:
- Express Air Courier: Standard studio dispatch targets 24 to 48-hour express delivery across serviceable Indian pincodes.
- Free Shipping: Orders above ₹999 qualify for complimentary express air courier delivery. Studio Bag checkout currently provides complimentary express air courier on qualifying orders.
- Secure Doorstep Delivery OTP: Every confirmed order receives a unique 4-digit Doorstep Delivery OTP. For anti-fraud protection, share this OTP only in person when the delivery executive hands over your physical parcel—never share it over phone calls or WhatsApp.
- Order Tracking: Track live shipment milestones on /track-order using your MZ-XXXXXX Order ID or AWB number.`,
  },
  {
    docId: "myzon-payment-methods",
    title: "MyZon Accepted Payment Methods",
    category: "payment_methods",
    source: "MyZon Checkout Guide — Payment Methods",
    content: `MyZon supports four secure checkout payment modes on the Cart checkout page (/cart):
1. Cash on Delivery (COD): Pay via cash or UPI QR upon doorstep delivery.
2. UPI / Instant QR: Google Pay, PhonePe, Paytm, and BHIM UPI.
3. Credit / Debit Card: Visa, Mastercard, RuPay, and American Express.
4. Net Banking: HDFC, ICICI, SBI, Axis, and all major Indian banks.
Note: MyZon AI does not automatically place orders, collect card numbers, or charge payments; all purchases are completed securely by the user in the checkout flow.`,
  },
  {
    docId: "myzon-faq",
    title: "MyZon Frequently Asked Questions (FAQ)",
    category: "faq",
    source: "MyZon Help Center — FAQ",
    content: `Frequently Asked Questions:
Q: How do I track my order?
A: Open the Track Shipment page (/track-order) and enter your Order ID (such as MZ-123456) or AWB tracking number. You can also ask MyZon AI to track a specific order ID.
Q: How do I sign in without a password?
A: Click Sign In, enter your name and 10-digit Indian mobile number (or email), and verify using the 6-digit OTP code.
Q: Where do I find my Doorstep Delivery OTP?
A: Your 4-digit Delivery OTP is shown on the order confirmation screen, sent via SMS, and available inside the Track Shipment page (/track-order) with a Resend SMS option.
Q: Can I cancel an order after placing it?
A: Yes, if the order is still in Pending or Processing status and has not shipped yet. Ask MyZon AI to check cancellation eligibility and confirm cancellation.
Q: Can I compare products before buying?
A: Yes! Ask MyZon AI to compare any two or more products by name or ID, including price, ratings, discounts, and specifications.`,
  },
  {
    docId: "myzon-support",
    title: "MyZon Customer Support & Concierge Information",
    category: "support",
    source: "MyZon Concierge — Support Information",
    content: `MyZon Customer Support & Concierge:
- 24/7 AI Assistance: MyZon AI is available anytime via the floating concierge button or at /ai to help with product discovery, comparisons, cart & wishlist management, order tracking, cancellations, returns, and policy questions.
- Self-Service Portals:
  • Track Orders & Resend Delivery OTP: /track-order
  • Shopping Bag & Verified Checkout: /cart
  • Saved Wishlist: /wishlist
  • Flash Vault Deals: /deals
- Security Reminder: MyZon support will never ask for your account login OTP, card CVV, UPI PIN, or ask you to share your Doorstep Delivery OTP before parcel arrival.`,
  },
  {
    docId: "myzon-product-guide",
    title: "MyZon Product Categories & Buying Guide",
    category: "product_guide",
    source: "MyZon Catalog Guide — Buying Tips",
    content: `MyZon Product Discovery Guide:
- Smartphones (/shop?category=smartphones): Flagship 5G devices from Apple (iPhone 15 series), Samsung (Galaxy S23/S24 Ultra, Z Flip5), OnePlus (OnePlus 12 / 12R), Google Pixel, Nothing, Xiaomi, iQOO, and Realme.
- Electronics & Audio (/shop?category=electronics): Wireless headphones, TWS earbuds, smartwatches, DSLR cameras, monitors, and laptops.
- Sacred Vedic Pooja Samagri (/shop?category=pooja-samagri): Brass akhand diyas, engraved pooja thalis, pure camphor (kapur), cow ghee wicks, and agarbatti/dhoop sets.
- Fashion & Footwear (/shop?category=fashion), Home Sanctuary (/shop?category=home-kitchen), Beauty & Health (/shop?category=beauty-health), Sports & Outdoors (/shop?category=sports-outdoors), Toys & Games (/shop?category=toys-games), and Books & Stationery (/shop?category=books-stationery).`,
  },
];

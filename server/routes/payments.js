// Payment routes for diamond purchases
const express = require('express');
const router = express.Router();

// Stripe configuration - set your secret key in environment variables
// STRIPE_SECRET_KEY should be set in production
const stripe = process.env.STRIPE_SECRET_KEY ? require('stripe')(process.env.STRIPE_SECRET_KEY) : null;

// Diamond packages configuration
const DIAMOND_PACKAGES = {
    diamonds_100: { amount: 100, price: 99, bonus: 0 },       // $0.99
    diamonds_500: { amount: 500, price: 499, bonus: 50 },     // $4.99
    diamonds_1200: { amount: 1200, price: 999, bonus: 200 },  // $9.99
    diamonds_2500: { amount: 2500, price: 1999, bonus: 500 }, // $19.99
    diamonds_6500: { amount: 6500, price: 4999, bonus: 1500 },// $49.99
    diamonds_14000: { amount: 14000, price: 9999, bonus: 4000 } // $99.99
};

// Create Stripe Checkout Session
router.post('/create-checkout-session', async (req, res) => {
    try {
        const { packageId } = req.body;
        
        // Validate package
        const pkg = DIAMOND_PACKAGES[packageId];
        if (!pkg) {
            return res.status(400).json({ error: 'Invalid package' });
        }
        
        // Check if Stripe is configured
        if (!stripe) {
            // Demo mode - return success without actual payment
            console.log('[PAYMENTS] Demo mode - Stripe not configured');
            return res.json({ 
                demo: true,
                diamonds: pkg.amount + pkg.bonus,
                message: 'Demo mode - payment simulated'
            });
        }
        
        // Get user from session/auth if available
        const userId = req.session?.userId || req.body.userId || 'guest_' + Date.now();
        
        // Create Stripe Checkout Session
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [
                {
                    price_data: {
                        currency: 'usd',
                        product_data: {
                            name: `${pkg.amount + pkg.bonus} Diamonds`,
                            description: pkg.bonus > 0 ? `${pkg.amount} + ${pkg.bonus} bonus diamonds` : `${pkg.amount} diamonds`,
                            images: ['https://dualedge.io/assets/diamonds.png'] // Update with actual image URL
                        },
                        unit_amount: pkg.price // Price in cents
                    },
                    quantity: 1
                }
            ],
            mode: 'payment',
            success_url: `${process.env.BASE_URL || 'http://localhost:3000'}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.BASE_URL || 'http://localhost:3000'}/?payment=cancelled`,
            client_reference_id: userId,
            metadata: {
                packageId,
                diamonds: pkg.amount + pkg.bonus,
                userId
            }
        });
        
        res.json({ 
            url: session.url,
            sessionId: session.id
        });
        
    } catch (error) {
        console.error('[PAYMENTS] Error creating checkout session:', error);
        res.status(500).json({ error: 'Failed to create checkout session' });
    }
});

// Stripe Webhook - Handle successful payments
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    
    if (!stripe || !webhookSecret) {
        console.log('[PAYMENTS] Webhook received but Stripe not configured');
        return res.status(400).send('Webhook not configured');
    }
    
    let event;
    
    try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
        console.error('[PAYMENTS] Webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    
    // Handle the checkout.session.completed event
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        
        const userId = session.client_reference_id;
        const diamonds = parseInt(session.metadata.diamonds);
        
        console.log(`[PAYMENTS] Payment successful for user ${userId}: ${diamonds} diamonds`);
        
        // In production, update user's diamond balance in database
        // await db.addDiamonds(userId, diamonds);
        
        // For now, log the successful payment
        // The client will poll or receive a push notification for balance update
    }
    
    res.json({ received: true });
});

// Verify payment status (called by client after redirect)
router.get('/verify-payment', async (req, res) => {
    try {
        const { session_id } = req.query;
        
        if (!stripe) {
            return res.json({ 
                status: 'demo',
                message: 'Demo mode - payment not actually processed'
            });
        }
        
        const session = await stripe.checkout.sessions.retrieve(session_id);
        
        if (session.payment_status === 'paid') {
            res.json({
                status: 'success',
                diamonds: parseInt(session.metadata.diamonds)
            });
        } else {
            res.json({
                status: 'pending',
                message: 'Payment not yet completed'
            });
        }
    } catch (error) {
        console.error('[PAYMENTS] Error verifying payment:', error);
        res.status(500).json({ error: 'Failed to verify payment' });
    }
});

module.exports = router;


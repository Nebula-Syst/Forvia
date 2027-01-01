// The Stripe account this instance sells with, shared by payments.js and subscriptions.js.
import Stripe from 'stripe';

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
export const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
// Used only to build the Checkout success/cancel redirect targets — forvia-core already reads
// this exact same env var the exact same way, for its own absolute-URL needs (email links).
export const ORIGIN = process.env.ORIGIN || 'http://localhost:8080';
// null = nothing is for sale here.
export const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

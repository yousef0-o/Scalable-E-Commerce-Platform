const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:8000';

interface TestContext {
  token: string;
  userId: string;
  userEmail: string;
  productId: string;
  productPrice: number;
  productName: string;
  orderId: string;
  orderAmount: number;
  paymentId: string;
}

const context: Partial<TestContext> = {};

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${message}`);
    throw new Error(message);
  }
  console.log(`  ✅ ${message}`);
}

async function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runE2ETests() {
  console.log('\n======================================================');
  console.log('🧪 Running Automated End-to-End Microservices E2E Test');
  console.log(`🌐 Target Gateway: ${GATEWAY_URL}`);
  console.log('======================================================\n');

  try {
    // ----------------------------------------------------
    // Test 1: Gateway & Services Health Check
    // ----------------------------------------------------
    console.log('🔹 Step 1: Health Check (Aggregated across all microservices)');
    const healthRes = await fetch(`${GATEWAY_URL}/health`);
    const healthData: any = await healthRes.json();
    assert(healthRes.status === 200 || healthRes.status === 503, 'Health endpoint responds with JSON');
    console.log('  -> Health status:', healthData.status);

    // ----------------------------------------------------
    // Test 2: User Registration & Authentication
    // ----------------------------------------------------
    console.log('\n🔹 Step 2: User Registration & JWT Authentication');
    const email = `e2e_user_${Date.now()}@example.com`;
    const registerRes = await fetch(`${GATEWAY_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'SecurePassword123!',
        firstName: 'Elena',
        lastName: 'Rostova',
        role: 'CUSTOMER',
        phone: '+1-555-0188',
      }),
    });
    const registerData: any = await registerRes.json();
    assert(registerRes.status === 201, `Registration status 201 (Got: ${registerRes.status})`);
    assert(!!registerData.data?.accessToken, 'Access Token received');
    assert(registerData.data?.user?.email === email, 'User email matches payload');

    context.token = registerData.data.accessToken;
    context.userId = registerData.data.user.id;
    context.userEmail = email;

    // ----------------------------------------------------
    // Test 3: User Profile & Address Creation
    // ----------------------------------------------------
    console.log('\n🔹 Step 3: User Profile & Address Management');
    const addressRes = await fetch(`${GATEWAY_URL}/api/users/addresses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${context.token}`,
      },
      body: JSON.stringify({
        street: '456 Innovation Way',
        city: 'Seattle',
        state: 'WA',
        postalCode: '98101',
        country: 'USA',
        isDefault: true,
      }),
    });
    const addressData: any = await addressRes.json();
    assert(addressRes.status === 201, 'Address added successfully');
    assert(addressData.data?.city === 'Seattle', 'Address city confirmed');

    // ----------------------------------------------------
    // Test 4: Product Catalog & Category Queries
    // ----------------------------------------------------
    console.log('\n🔹 Step 4: Product Catalog Search & Category Lookup');
    const catalogRes = await fetch(`${GATEWAY_URL}/api/products?limit=5`);
    const catalogData: any = await catalogRes.json();
    assert(catalogRes.status === 200, 'Catalog query returns 200');
    assert(Array.isArray(catalogData.data) && catalogData.data.length > 0, 'Products found in catalog');

    const testProduct = catalogData.data[0];
    context.productId = testProduct.id;
    context.productPrice = testProduct.price;
    context.productName = testProduct.name;
    console.log(`  -> Selected Product for Checkout: "${testProduct.name}" ($${testProduct.price}, Stock: ${testProduct.stock})`);

    // ----------------------------------------------------
    // Test 5: Shopping Cart Flow
    // ----------------------------------------------------
    console.log('\n🔹 Step 5: Shopping Cart Management');
    const addCartRes = await fetch(`${GATEWAY_URL}/api/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${context.token}`,
      },
      body: JSON.stringify({
        productId: context.productId,
        name: context.productName,
        price: context.productPrice,
        quantity: 2,
      }),
    });
    const addCartData: any = await addCartRes.json();
    assert(addCartRes.status === 200, 'Item added to cart');
    assert(addCartData.data?.totalItems >= 2, 'Cart total items count verified');
    const expectedSubtotal = Number((context.productPrice! * 2).toFixed(2));
    assert(addCartData.data?.totalAmount === expectedSubtotal, `Cart total amount matches calculation ($${expectedSubtotal})`);

    // ----------------------------------------------------
    // Test 6: Order Placement & Checkout Workflow
    // ----------------------------------------------------
    console.log('\n🔹 Step 6: Order Placement & Stock Reservation Checkout Flow');
    const orderRes = await fetch(`${GATEWAY_URL}/api/orders/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${context.token}`,
      },
      body: JSON.stringify({
        items: [
          {
            productId: context.productId,
            productName: context.productName,
            price: context.productPrice,
            quantity: 2,
          },
        ],
        shippingAddress: {
          street: '456 Innovation Way',
          city: 'Seattle',
          state: 'WA',
          postalCode: '98101',
          country: 'USA',
        },
        currency: 'USD',
        notes: 'Please leave at front desk',
      }),
    });
    const orderData: any = await orderRes.json();
    assert(orderRes.status === 201, 'Order created with status 201');
    assert(orderData.data?.status === 'PENDING', 'Order initialized in PENDING status');
    assert(orderData.data?.totalAmount === expectedSubtotal, 'Order total amount matches expected sum');

    context.orderId = orderData.data.id;
    context.orderAmount = orderData.data.totalAmount;
    console.log(`  -> Placed Order ID: ${context.orderId} (Total: $${context.orderAmount})`);

    // ----------------------------------------------------
    // Test 7: Payment Processing with Idempotency Protection
    // ----------------------------------------------------
    console.log('\n🔹 Step 7: Payment Processing & Idempotency Key Verification');
    const idempotencyKey = `e2e_idem_${Date.now()}`;
    const paymentRes = await fetch(`${GATEWAY_URL}/api/payments/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${context.token}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        orderId: context.orderId,
        amount: context.orderAmount,
        currency: 'USD',
        method: 'CREDIT_CARD',
        paymentDetails: {
          cardNumber: '4242424242424242',
          cardExpMonth: 12,
          cardExpYear: 2028,
          cvv: '123',
        },
      }),
    });
    const paymentData: any = await paymentRes.json();
    assert(paymentRes.status === 200, 'Payment returned 200 OK');
    assert(paymentData.data?.status === 'SUCCEEDED', 'Payment status is SUCCEEDED');
    assert(!!paymentData.data?.transactionId, 'Payment transaction ID issued');

    context.paymentId = paymentData.data.id;

    // Retry with SAME idempotency key to prove duplicate request returns identical recorded payment
    const retryPaymentRes = await fetch(`${GATEWAY_URL}/api/payments/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${context.token}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        orderId: context.orderId,
        amount: context.orderAmount,
        currency: 'USD',
        method: 'CREDIT_CARD',
      }),
    });
    const retryPaymentData: any = await retryPaymentRes.json();
    assert(retryPaymentRes.status === 200, 'Idempotent payment retry returned 200 OK');
    assert(retryPaymentData.data?.id === context.paymentId, 'Idempotent response returned identical payment ID without double charging');

    // ----------------------------------------------------
    // Test 8: Asynchronous Domain Event Propagation & Order State Update
    // ----------------------------------------------------
    console.log('\n🔹 Step 8: Domain Event Propagation Verification');
    await wait(800); // Allow async event bus delivery

    const getOrderRes = await fetch(`${GATEWAY_URL}/api/orders/${context.orderId}`, {
      headers: { Authorization: `Bearer ${context.token}` },
    });
    const getOrderData: any = await getOrderRes.json();
    assert(getOrderRes.status === 200, 'Order retrieval succeeded');
    assert(getOrderData.data?.status === 'PAID', `Order transitioned to PAID status via event bus (Current: ${getOrderData.data?.status})`);
    assert(getOrderData.data?.paymentId === context.paymentId, 'Order linked to payment ID');

    // ----------------------------------------------------
    // Test 9: Notification Audit Log Inspection
    // ----------------------------------------------------
    console.log('\n🔹 Step 9: Notification Audit Trail Verification');
    const notifRes = await fetch(`${GATEWAY_URL}/api/notifications/my`, {
      headers: { Authorization: `Bearer ${context.token}` },
    });
    const notifData: any = await notifRes.json();
    assert(notifRes.status === 200, 'Notification logs queried successfully');
    assert(Array.isArray(notifData.data) && notifData.data.length >= 1, `Notifications recorded for user (${notifData.data?.length} notifications logged)`);

    console.log('\n======================================================');
    console.log('🎉 ALL 9 END-TO-END MICROSERVICES TESTS PASSED!');
    console.log('======================================================\n');
  } catch (err: any) {
    console.error('\n❌ End-to-End Test Suite Failed:', err.message);
    process.exit(1);
  }
}

runE2ETests();

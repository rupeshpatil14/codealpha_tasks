import json
from decimal import Decimal
from django.shortcuts import render
from django.http import JsonResponse
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import transaction
from django.views.decorators.http import require_http_methods
from .models import Product, Order, OrderItem


def seed_initial_products():
    if Product.objects.exists():
        return
    initial_data = [
        {
            "name": "AeroSound Pro ANC Headphones",
            "category": "Audio",
            "price": Decimal("149.99"),
            "original_price": Decimal("199.99"),
            "rating": Decimal("4.8"),
            "reviews_count": 342,
            "stock": 18,
            "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80",
            "description": "Hybrid active noise-canceling wireless over-ear headphones with 35-hour battery life and spatial audio.",
            "specs": ["Bluetooth 5.3", "35h Battery", "USB-C Fast Charge", "Foldable Design"]
        },
        {
            "name": "TactilePro RGB Mechanical Keyboard",
            "category": "Computing",
            "price": Decimal("89.50"),
            "original_price": Decimal("119.00"),
            "rating": Decimal("4.7"),
            "reviews_count": 218,
            "stock": 24,
            "image_url": "https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?w=600&q=80",
            "description": "75% compact hot-swappable mechanical keyboard with CNC aluminum chassis and customizable RGB.",
            "specs": ["Hot-Swappable Switches", "Aluminum Frame", "N-Key Rollover", "Detachable USB-C"]
        },
        {
            "name": "PulseFit AMOLED Smart Watch",
            "category": "Wearables",
            "price": Decimal("179.00"),
            "original_price": Decimal("229.00"),
            "rating": Decimal("4.6"),
            "reviews_count": 510,
            "stock": 14,
            "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80",
            "description": "Always-on AMOLED fitness smartwatch with built-in GPS, SpO2 monitoring, and 10-day battery.",
            "specs": ["1.43\" AMOLED Display", "5ATM Waterproof", "Dual-Band GPS", "10-Day Battery"]
        },
        {
            "name": "UltraView 4K Studio Webcam",
            "category": "Accessories",
            "price": Decimal("74.99"),
            "original_price": Decimal("99.99"),
            "rating": Decimal("4.5"),
            "reviews_count": 129,
            "stock": 30,
            "image_url": "https://images.unsplash.com/photo-1587826080692-f439cd0b70da?w=600&q=80",
            "description": "4K Ultra HD webcam with auto-framing, low-light HDR correction, and dual noise-canceling mics.",
            "specs": ["4K 30fps / 1080p 60fps", "Privacy Shutter", "Dual Stereo Mics", "Plug & Play USB-C"]
        },
        {
            "name": "ErgoLift Aluminum Laptop Stand",
            "category": "Accessories",
            "price": Decimal("39.99"),
            "original_price": Decimal("54.99"),
            "rating": Decimal("4.9"),
            "reviews_count": 640,
            "stock": 40,
            "image_url": "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=600&q=80",
            "description": "Precision-milled ventilated laptop riser engineered for 10 to 17-inch notebooks.",
            "specs": ["Anodized Aluminum", "Silicone Grip Pads", "Open-Air Cooling", "Supports up to 10kg"]
        },
        {
            "name": "VoltDrive 1TB NVMe Portable SSD",
            "category": "Computing",
            "price": Decimal("109.00"),
            "original_price": Decimal("139.00"),
            "rating": Decimal("4.8"),
            "reviews_count": 285,
            "stock": 22,
            "image_url": "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?w=600&q=80",
            "description": "Pocket-sized rugged external SSD delivering up to 1,050MB/s read speeds over USB 3.2 Gen 2.",
            "specs": ["1050 MB/s Transfer", "Shock Resistant", "USB-C & USB-A Cables", "256-bit Encryption"]
        }
    ]
    for item in initial_data:
        Product.objects.create(**item)


def index(request):
    seed_initial_products()
    return render(request, 'store/index.html')


def serialize_product(p):
    return {
        "id": p.id,
        "name": p.name,
        "category": p.category,
        "price": float(p.price),
        "original_price": float(p.original_price) if p.original_price else None,
        "discount": p.discount_percent,
        "rating": float(p.rating),
        "reviews_count": p.reviews_count,
        "stock": p.stock,
        "image": p.image_url,
        "description": p.description,
        "specs": p.specs,
    }


@require_http_methods(["GET", "POST"])
def api_products(request):
    seed_initial_products()
    if request.method == "GET":
        products = Product.objects.all().order_by('id')
        return JsonResponse([serialize_product(p) for p in products], safe=False)

    data = json.loads(request.body)
    price = Decimal(str(data.get("price", 0)))
    orig = data.get("original_price")
    product = Product.objects.create(
        name=data["name"],
        category=data.get("category", "Computing"),
        price=price,
        original_price=Decimal(str(orig)) if orig else price * Decimal("1.2"),
        stock=int(data.get("stock", 10)),
        image_url=data.get("image") or "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=600&q=80",
        description=data.get("description", "Added via ShopSphere Store Studio."),
        specs=data.get("specs", ["1-Year Warranty", "Fast Shipping"]),
    )
    return JsonResponse(serialize_product(product), status=201)


@require_http_methods(["GET", "PATCH", "DELETE"])
def api_product_detail(request, pk):
    try:
        product = Product.objects.get(pk=pk)
    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found"}, status=404)

    if request.method == "GET":
        return JsonResponse(serialize_product(product))

    if request.method == "PATCH":
        data = json.loads(request.body)
        if "name" in data:
            product.name = data["name"]
        if "price" in data:
            product.price = Decimal(str(data["price"]))
        if "stock" in data:
            product.stock = int(data["stock"])
        product.save()
        return JsonResponse(serialize_product(product))

    if request.method == "DELETE":
        product.delete()
        return JsonResponse({"deleted": True})


@require_http_methods(["POST"])
def api_register(request):
    data = json.loads(request.body)
    username = data.get("username", "").strip()
    email = data.get("email", "").strip()
    password = data.get("password", "")

    if not username or not email or not password:
        return JsonResponse({"error": "All fields are required."}, status=400)
    if User.objects.filter(username=username).exists():
        return JsonResponse({"error": "Username already taken."}, status=400)

    user = User.objects.create_user(username=username, email=email, password=password)
    login(request, user)
    return JsonResponse({"user": {"id": user.id, "username": user.username, "email": user.email}}, status=201)


@require_http_methods(["POST"])
def api_login(request):
    data = json.loads(request.body)
    username = data.get("username", "").strip()
    password = data.get("password", "")

    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({"error": "Invalid username or password."}, status=400)

    login(request, user)
    return JsonResponse({"user": {"id": user.id, "username": user.username, "email": user.email}})


@require_http_methods(["POST"])
def api_logout(request):
    logout(request)
    return JsonResponse({"message": "Logged out"})


def api_me(request):
    if request.user.is_authenticated:
        return JsonResponse({"user": {"id": request.user.id, "username": request.user.username, "email": request.user.email}})
    return JsonResponse({"user": None})


@require_http_methods(["GET", "POST"])
def api_orders(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please log in to continue."}, status=401)

    if request.method == "GET":
        orders = Order.objects.filter(user=request.user).order_by('-created_at')
        payload = []
        for o in orders:
            payload.append({
                "id": o.id,
                "total": float(o.total_amount),
                "discount": float(o.discount_amount),
                "shipping_address": o.shipping_address,
                "status": o.status,
                "created_at": o.created_at.strftime("%b %d, %Y %I:%M %p"),
                "items": [
                    {"name": i.product_name, "price": float(i.price), "quantity": i.quantity}
                    for i in o.items.all()
                ],
            })
        return JsonResponse(payload, safe=False)

    data = json.loads(request.body)
    cart_items = data.get("items", [])
    address = data.get("shipping_address", "").strip()
    promo = data.get("promo_code", "").strip().upper()

    if not cart_items or not address:
        return JsonResponse({"error": "Cart items and shipping address are required."}, status=400)

    with transaction.atomic():
        subtotal = Decimal("0.00")
        verified_items = []

        for item in cart_items:
            product = Product.objects.select_for_update().get(pk=item["id"])
            qty = int(item["quantity"])
            if product.stock < qty:
                return JsonResponse({"error": f"Insufficient stock for {product.name}."}, status=400)
            product.stock -= qty
            product.save()
            subtotal += product.price * qty
            verified_items.append((product, qty))

        discount = (subtotal * Decimal("0.10")).quantize(Decimal("0.01")) if promo == "SAVE10" else Decimal("0.00")
        total = subtotal - discount

        order = Order.objects.create(
            user=request.user,
            shipping_address=address,
            promo_code=promo,
            discount_amount=discount,
            total_amount=total,
        )
        for product, qty in verified_items:
            OrderItem.objects.create(
                order=order,
                product=product,
                product_name=product.name,
                price=product.price,
                quantity=qty,
            )

    return JsonResponse({"order_id": order.id, "total": float(total)}, status=201)

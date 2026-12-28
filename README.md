# 🛍️ CampusKart

### Everything campus needs. One marketplace.

CampusKart is a student-exclusive marketplace designed to make buying, selling, renting, and exchanging campus essentials easier and more accessible.

It connects students within their college community, allowing them to find affordable products, reuse items, and give their unused belongings a second life.

## 🌿 About the Project

College students often need items such as calculators, lab coats, stationery, electronics, furniture, and hostel essentials. Buying everything new can be expensive, while finding someone on campus who already has what you need can be difficult.

**CampusKart solves this problem by bringing the campus marketplace into one platform.**

It creates a convenient student-to-student ecosystem where students can discover products, connect with sellers, and exchange or rent useful items.

## ✨ Features

- 🔐 **Student Authentication** – Secure registration, login, Google sign-in, and email verification.
- 🛒 **Student Marketplace** – Browse campus essentials listed by other students.
- 📦 **Buy & Sell** – Create, manage, and explore product listings.
- 🔄 **Rent & Exchange** – Request rentals and propose item exchanges.
- 🔍 **Smart Search & Filters** – Find products using search, categories, prices, and sorting.
- ❤️ **Favourites** – Save products for later.
- 💬 **Real-Time Messaging** – Connect and communicate with other students.
- 🔔 **Notifications** – Stay updated about messages, rental requests, exchanges, and verification decisions.
- 👤 **Student Dashboard** – Manage listings, favourites, requests, conversations, and profile details.
- 🛡️ **Admin Dashboard** – Manage users, listings, reports, and student verification requests.
- 🔒 **Firebase Security** – Firestore and Storage security rules for protected application operations.

## 🧰 Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend development |
| TypeScript | Type-safe development |
| Tailwind CSS | Styling and responsive UI |
| Firebase Authentication | User authentication |
| Cloud Firestore | Database and real-time data |
| Firebase Storage | Product image storage |
| Vite | Development and build tooling |
| Lucide Icons | Interface icons |

## 📂 Project Structure

```text
CampusKart/
├── src/
│   ├── assets/
│   ├── components/
│   ├── context/
│   ├── lib/
│   ├── pages/
│   ├── services/
│   ├── types/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── firestore.rules
├── storage.rules
├── firebase-blueprint.json
├── firebase-applet-config.json
├── package.json
├── vite.config.ts
└── README.md
```

## ⚙️ Getting Started

Follow these steps to run CampusKart locally.

### 1. Clone the repository

```bash
git clone https://github.com/mounibogisetti-cyber/campuskart.git
```

### 2. Navigate to the project directory

```bash
cd CampusKart
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure Firebase

Set up a Firebase project and configure the required services:

- Firebase Authentication
- Cloud Firestore
- Firebase Storage

Ensure the application uses the correct Firebase project configuration.

### 5. Start the development server

```bash
npm run dev
```

### 6. Build the application

```bash
npm run build
```

### 7. Run TypeScript checks

```bash
npm run lint
```

## 🔐 Security

CampusKart uses Firebase security rules to protect student data and marketplace operations.

Security measures include:

- Authenticated user access.
- Verified student requirements for restricted marketplace operations.
- Listing ownership validation.
- Protected administrator privileges.
- Restricted access to private conversations and notifications.
- Image upload validation and file-size restrictions.

**Note:** Configure and deploy both Firestore and Storage rules before using the application in a live environment.

## 🚀 Future Enhancements

- 💳 Secure online payment integration.
- ⭐ Student seller ratings and reviews.
- 📍 College-based marketplace discovery.
- 📱 Mobile application.
- 📊 Advanced marketplace analytics.
- 📩 Enhanced notification and communication features.

## 🎯 Vision

CampusKart aims to build a connected and affordable campus ecosystem where students can share resources, reduce unnecessary spending, and make better use of items within their college community.

**Buy smart. Sell easy. Share more.**

---

## 👩‍💻 Developed By

**Mounika Bogisetti**

Computer Science & Engineering Student

## ⭐ Support

If you find CampusKart interesting, consider giving the repository a ⭐ on GitHub!

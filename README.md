# PantryPal

This serves as the startup specification for my web app Pantry Pal. The web app aims to incorporate technologies in order to showcase applicable skills in a modern job market. To see a description of the app itself, see the elevator pitch below.

## 🚀 Specification Deliverable

For this deliverable I did the following:

- [x] Proper use of Markdown
- [x] A concise and compelling elevator pitch
- [x] Description of key features
- [x] Description of how you will use each technology
- [x] One or more rough sketches of your application. Images must be embedded in this file using Markdown image references.

### Elevator pitch

PantryPal is a social recipe-sharing application designed to reduce food waste and decision fatigue by helping users cook with ingredients they already have. The application combines pantry tracking, social media chat functionality, and an AI-powered assistant chef to recommend recipes tailored to user preferences and available ingredients in their own pantry. Real-time features allow users to interact with friends through shared recipes, group chats, an automated shopping list, and polls to find the answer for the hardest question: what's for dinner tonight?

### Design


The application is designed around four primary views:
1. Pantry View – Manage ingredients currently available in your pantry.
2. Feed & Recipes View – View recipes saved by followed users.
3. AI assistant - Generate recipe ideas using the ingredients in your pantry.
4. Planning View – Shopping list and meal calendar that automatically update based on saved recipes.

![Design image](https://github.com/user-attachments/assets/e0fa94b1-a1f8-4a61-a77c-ed3e99e2148c)

<img src="https://github.com/user-attachments/assets/b74d49af-2172-447f-a9e2-c07ebf96a5ed" alt="Screenshot" width="300">

### Key features

**Pantry Tracking:** Users maintain an updatable list of ingredients in their kitchen, including quantities and categories.

**Social Recipe Discovery:** Users can follow others and view recipes they have saved, creating a lightweight social feed.

**AI Assistant Chef:** Users can prompt an AI assistant to receive recipe recommendations based on pantry contents, dietary preferences, and time constraints. Saved recipes can automatically generate shopping list items for missing ingredients.

**Real-Time Interaction (Supporting Feature):** Group chat and live updates allow users to share recipes and vote in polls to decide what to cook together.

**Meal Planning (Supporting Feature):** Recipes added to a calendar automatically update pantry and shopping list data.


### Technologies

I am going to use the required technologies in the following ways.

1. **HTML** - Provides the structure for all pages, including forms, lists, and navigation.
2. **CSS** - Used for layout, styling, and responsiveness. Flexbox and Grid will ensure the application adapts to different screen sizes.
3. **React** - Client-side rendering, and state management. React components will encapsulate pantry items, recipes, feeds, and chat views.
4. **Service** - A Node.js/Express backend will manage authentication, data persistence, API endpoints, and WebSocket connections.
   Endpoints:
       Register,
       Login,
       Logout,
       Follow,
       Unfollow,
       Feed,
       Pantry
6. **DB/Login** - MongoDB will store user accounts, pantry items, recipes, follows, shopping lists, and meal plans. Authentication will restrict access to user-specific data.
7. **WebSocket** - WebSockets will provide real-time updates for group chat messages, live polls, and notifications when followed users save recipes.

## 🚀 AWS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [ x ] **Server deployed and accessible with custom domain name** - [My server link](https://startup.pantrypal.click).
- [ x ] **IMPORTANT (grading): deploy Simon to subdomain** - The course Simon app must be deployed to `https://simon.pantrypal.click` (don’t skip this or you may receive a 0).

**Helpful Info**:
- Command to SSH into server: ssh -i ~/keys/pantryPal_production.pem ubuntu@98.84.77.7
- public elastic IP address: 98.84.77.7
 - Deploy script supports a source directory: `./deployFiles.sh -k <key.pem> -h <host> -s <service> -d <sourceDir>`

## 🚀 HTML deliverable

Startup URL: https://startup.pantrypal.click/index.html

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **HTML pages** - Six main HTML pages created: index.html (login), register.html (account creation), pantry.html (inventory management), recipes.html (social feed), calendar.html (meal planning), and ailanding.html (AI assistant).
- [x] **Proper HTML element usage** - All pages use semantic HTML with proper `<header>`, `<nav>`, `<main>`, `<footer>`, `<section>`, `<article>`, `<form>`, `<fieldset>`, and `<details>` elements. DOCTYPE, lang attributes, meta charset, and viewport tags included on all pages.
- [x] **Links** - Consistent navigation structure across all pages with links to Home, Pantry, Recipes, Calendar, and AI Assistant. Links between authentication pages (login/register). GitHub repository link displayed on home page.
- [x] **Text** - Home page includes a short “What PantryPal does” description. Recipes and AI pages include explanatory text and example placeholder outputs (sample prompt + sample response).
- [x] **3rd party API placeholder** - `recipes.html` includes a “Discover new recipes” section with a search form, mock results, and a documented planned endpoint (`GET /api/external/recipes?q=...`). `ailanding.html` includes a prompt form posting to `POST /api/ai` plus a static example prompt/response.
- [x] **Images** - PantryPal logo included on login page with proper alt text and responsive sizing. Images folder created for additional assets.
- [x] **Login placeholder** - Complete authentication flow with email/password login form (index.html) posting to /api/login endpoint. Account creation form (register.html) with confirm password field posting to /api/register endpoint.
- [x] **DB data placeholder** - Pantry page displays 7 food categories with sample ingredients (Proteins, Dairy, Vegetables, Fruits, Grains, Pantry Staples, Beverages). Recipes page shows recipe cards with ingredients. Calendar displays meal plan data. All elements prepared with data attributes for backend integration.
- [x] **WebSocket placeholder** - `pantry.html` includes a “Live updates” section with connect/send UI, a message log, and a documented planned endpoint (`ws(s)://<host>/ws`).

## 🚀 CSS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Visually appealing colors and layout. No overflowing elements.** - Implemented a cohesive color scheme with proper spacing, margins, and padding. Content is properly contained with no horizontal scrolling or overflowing elements.
- [x] **Use of a CSS framework** - Integrated a CSS framework (Bootstrap or custom grid system) for consistent styling and pre-built components like cards, forms, and navigation elements.
- [x] **All visual elements styled using CSS** - Applied custom styling to all components including headers, navigation, forms, buttons, cards, and footers. Each page has dedicated CSS files (global.css, pantry.css, recipes.css, calendar.css, aiLanding.css).
- [x] **Responsive to window resizing using flexbox and/or grid display** - Used CSS Flexbox and Grid layouts to create responsive designs that adapt to different screen sizes. Navigation, content sections, and cards reorganize appropriately for mobile, tablet, and desktop views.
- [x] **Use of a imported font** - Imported custom fonts (e.g., Google Fonts) to enhance typography and create a professional appearance across all pages.
- [x] **Use of different types of selectors including element, class, ID, and pseudo selectors** - Utilized element selectors for base styling, class selectors for reusable components, ID selectors for unique elements, and pseudo-selectors (e.g., :hover, :focus, :nth-child) for interactive states and dynamic styling.

## 🚀 React part 1: Routing deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Bundled using Vite** - Created a Vite-based React project with automatic bundling and hot module replacement. The project uses `npm run dev` for local development and `npm run build` for production bundling.
- [x] **Components** - Converted HTML pages into React components with proper JSX structure. Created six main components: Login, Register, Pantry, Recipes, Calendar, and AILanding. Each component is organized in its own directory with accompanying CSS files.
- [x] **Router** - Implemented React Router with BrowserRouter, Routes, and Route components. Navigation links use NavLink. All pages are routable through `/login`, `/register`, `/pantry`, `/recipes`, `/calendar`, and `/ai-assistant` paths with proper navigation structure in the header.

## 🚀 React part 2: Reactivity deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **All functionality implemented or mocked out** - Fully functional meal planning with calendar, shopping list, recipe management (save, delete, add to calendar/shopping list), pantry tracking with dynamic categories, and AI recipe assistant using OpenRouter third-party API with real recipe generation. Mock WebSocket-style notifications still run on an interval, but they now seed from backend friend endpoints.
- [x] **Hooks** - Extensive use of useState for component state management (recipes, friendsRecipes, shopping list, meal plan, pantry items, categories, modal visibility, selected days, notifications, form inputs). Using useEffect for loading data from localStorage on component mount, mock WebSocket notifications with setInterval, and cleaning up intervals on unmount.

### AI Assistant Functionality

- **AI-powered recipe generation** - Integrated OpenRouter API for real-time recipe generation based on available ingredients, time limits, servings, and dietary preferences. AI generates 2-3 custom recipes tailored to user inputs.
- **13 AI-accessible tools** - Full tool integration allowing AI to:
  - Check pantry inventory and categories (`get_user_pantry`)
  - Add/remove ingredients from pantry with category validation (`add_ingredient_to_pantry`, `remove_ingredient_from_pantry`)
  - Search and generate recipes (`search_recipes`)
  - Manage shopping lists (`add_to_shopping_list`, `remove_from_shopping_list`, `get_shopping_list`)
  - Save and retrieve recipes (`save_recipe`, `get_user_recipes`)
  - Manage pantry categories (`add_category_to_pantry`, `remove_category_from_pantry`)
  - Schedule meals on calendar (`add_recipe_to_calendar`, `remove_recipe_from_calendar`)
- **Dynamic pantry categories** - User-managed categories are persisted through backend pantry endpoints and are available to AI tools for validation and updates.
- **Conversation persistence** - Chat history persists across page navigation using module-level cache that survives page navigation.
- **Anti-hallucination safeguards** - Explicit AI instructions prevent tool hallucination with concrete examples and requirement language (e.g., This one was a headache).
- **Ingredient normalization** - Algorithm that strips parenthetical content, normalizes whitespace, and performs case-insensitive comparison across all tool operations.
- **Markdown rendering** - AI responses rendered as markdown with proper formatting for recipe instructions and lists.
- **Error handling and fallbacks** - Graceful fallback to simplified recipes if AI generation fails, comprehensive error messages guiding users to correct usage.

## 🚀 Service deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Node.js/Express HTTP service** - Implemented service in `service/index.js` with Express middleware, auth/session handling, and feature endpoints.
- [x] **Static middleware for frontend** - Express serves the deployed frontend bundle from `public` using static middleware.
- [x] **Calls to third party endpoints** - Integrated OpenRouter API for AI-powered recipe generation and meal planning assistance.
- [x] **Backend service endpoints** - Added endpoints for auth/session, pantry, recipes, shopping list, meal plan, and friends feed data.
- [x] **Frontend calls service endpoints** - Frontend now uses API-backed requests across auth, pantry, recipes, calendar/meal plan, and friends activity/recipes.
- [x] **Supports registration, login, logout, and restricted endpoint** - Implemented register/login/logout/session plus protected routes that require authentication.
- [x] **Uses BCrypt to hash passwords** - Passwords are hashed with bcryptjs before storing user records in the service.

### Service Endpoint Summary

- `POST /api/auth/register`
- `POST /api/auth/login`
- `DELETE /api/auth/logout`
- `GET /api/auth/session`
- `GET /api/user/me` (restricted)
- `GET /api/pantry`
- `PUT /api/pantry`
- `PUT /api/pantry/categories`
- `GET /api/recipes`
- `POST /api/recipes`
- `DELETE /api/recipes/:id`
- `GET /api/shopping-list`
- `PUT /api/shopping-list`
- `GET /api/meal-plan`
- `PUT /api/meal-plan`
- `GET /api/friends/activity`
- `GET /api/friends/recipes`

## 🚀 DB deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Stores data in MongoDB** - Replaced in-memory backend storage with MongoDB collections for pantry, recipes, shopping list, meal plan, and sessions. Verified persistence by writing and then reading data through service endpoints.
- [x] **Stores credentials in MongoDB** - User records are stored in MongoDB `users` collection with BCrypt password hashes, and authentication/session flow now validates against MongoDB-backed user data.

## 🚀 WebSocket deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

To give you a summary, websocket notifications are sent between two friends during certain events. You send a friend request to another user through the "friends" tab on the sidebar. You can now view and comment on shared recipes with that user. Saving a recipe shares that recipe with current friends and they receive a real-time notification at the time of the event. Clicking on your profile, than settings in the sidebar also changes websocket notification settings.

- [x] **Backend listens for WebSocket connection** - The Express HTTP server handles WebSocket upgrade requests using the `ws` library with `noServer: true` mode. Authentication is performed by parsing the auth cookie from the raw upgrade headers and validating it against MongoDB sessions before completing the handshake. Undelivered notifications are persisted to a `pending_notifications` collection so offline users receive them on next login.
- [x] **Frontend makes WebSocket connection** - `AuthContext.jsx` opens a `new WebSocket()` connection to `ws(s)://<host>/ws` when the user is authenticated and notifications are enabled. On mount, pending notifications are fetched from the backend via `GET /api/notifications`. The connection automatically closes on logout or component unmount.
- [x] **Data sent over WebSocket connection** - The backend sends real-time JSON notification messages (`recipe.shared`, `recipe.comment_added`, `friend.requested`) over WebSocket to the recipient, including ownership metadata (`recipeOwnerId`, `fromUserId`) for routing. The server echoes client messages for bidirectional demonstration and sends keep-alive pings every 30 seconds.
- [x] **WebSocket data displayed in the application interface** - Incoming notifications trigger banners at the top of the viewport and increment sidebar notification badges. Unread comments on recipes between friends also send notifications through sidebar badges. Individual recipe cards show per-recipe comment count on their action bars, and friend accordion headers show per-friend new-share badges. All badges decrement on read, and the corresponding `pending_notifications` records are deleted from MongoDB via `DELETE` endpoints.
- [x] **Application is fully functional** - All features work end-to-end: recipe CRUD with sharing, friend management with search/accept/reject, threaded comments via slide-out panel, AI recipe assistant, meal planner with calendar, pantry tracking, and real-time WebSocket notifications with offline persistence. No mocks or placeholders remain.

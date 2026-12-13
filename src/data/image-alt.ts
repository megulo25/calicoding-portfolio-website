// =============================================================================
// Descriptive alt text for gallery images, keyed by `/public` path.
// Images without an entry fall back to "<project> screen N".
// =============================================================================

export const IMAGE_ALT: Readonly<Record<string, string>> = {
  // StreamNest — Apple TV
  "/images/streamnest/tv-home.jpg":
    "StreamNest on Apple TV: an inset billboard for the show Ember Valley with its title art, genre, year, a one-line synopsis and Play and More Info buttons, above a row of genre tiles.",
  "/images/streamnest/tv-browse-row.jpg":
    "Apple TV My List row with the focused tile expanded into a wide still for The Lantern Keepers, and its genre, year, season count and synopsis below.",
  "/images/streamnest/tv-continue-watching.jpg":
    "The Continue Watching row on Apple TV, with the focused tile pinned at the leading edge and red progress bars under each title, and the episode and time left below.",
  "/images/streamnest/tv-profiles.jpg":
    "StreamNest's Apple TV profile picker: Demo, Guest and Kids profiles, with Guest focused, and a Manage Profiles button.",
  "/images/streamnest/tv-paused.jpg":
    "After the player sits paused, Apple TV dims to a \"You're watching\" screen showing the show Ember Valley, season 1 episode 5, and a Paused label.",
  "/images/streamnest/tv-title-detail.jpg":
    "Apple TV detail page for Spring over full-screen artwork, with Resume (with progress), Play from beginning and Add to My List.",
  "/images/streamnest/tv-player.jpg":
    "Scrubbing through the film Spring on Apple TV: a thumbnail preview floats above the red progress bar, with elapsed and remaining time.",
  // StreamNest — iPhone
  "/images/streamnest/iphone-home.jpg":
    "iPhone home screen headed \"For Demo\" with Shows and Movies chips, a tall featured card for the film Charge with Play and My List buttons, and a Continue Watching row of portrait tiles with play buttons and red progress bars.",
  "/images/streamnest/iphone-title-detail.jpg":
    "iPhone title page for the series Northern Signal: a 16:9 preview at the top, the title logo, 2024, 8 episodes and Sci-Fi, a full-width Resume S1:E3 button with a progress bar, a Download (6) button, the synopsis, a My List button and the first Season 1 episode.",
  "/images/streamnest/iphone-player.jpg":
    "The iPhone player in landscape playing the short film Charge, with a back arrow, the title, skip back and forward 10 seconds, a pause button, a red scrubber with time remaining, and Speed and Fill controls.",
  "/images/streamnest/iphone-downloads.jpg":
    "iPhone Downloads screen with On This iPhone (6 videos, 2.9 GB), Server Downloads and Download Later rows, and a list of episodes on the phone: two paused part-way with progress bars and two saved on the device with check marks.",
  "/images/streamnest/iphone-search.jpg":
    "iPhone search for \"or\" showing three posters under In Your Library: Lowtide Harbor, Northern Signal and Orbit Nine.",
  "/images/streamnest/iphone-profiles.jpg":
    "iPhone \"Who's watching?\" screen with three profiles in two columns, Demo, Guest and Kids, and a Manage Profiles link.",
  // StreamNest — web admin
  "/images/streamnest/admin-library.jpg":
    "Web admin Library page in a black and red theme: a sidebar of sections and a grid of large poster tiles, each with title, year, number of files and size, with filter, sort and view options above.",
  "/images/streamnest/admin-activity.jpg":
    "Web admin Watch activity table: profile, title and episode, a progress bar with time watched, how long ago, and an in progress or watched badge, with a profile filter at the top right.",
  "/images/streamnest/admin-profiles.jpg":
    "Web admin Profiles table with Demo, Guest and Kids, each with a colored letter avatar, watch rows, last active and created dates, and Rename, Clear progress and Delete buttons.",
  // StreamNest — Android
  "/images/streamnest/android-home.jpg":
    "Android home screen headed \"For Demo\" with Shows and Movies chips, a tall featured card for the film Charge with Play and My List buttons, and a Continue Watching row of portrait tiles.",
  "/images/streamnest/android-title-detail.jpg":
    "Android title page for the series Northern Signal: a preview image with a back arrow and mute button, the title logo, 2024, 8 episodes and Sci-Fi, Resume S1:E3 and Download (8) buttons, the synopsis, My List and Start Over buttons, and the Season 1 episode list.",
  "/images/streamnest/android-search.jpg":
    "Android Search screen with an empty search field and a From Your Library list of titles, each with a thumbnail and a play button.",
  "/images/streamnest/android-downloads.jpg":
    "Android Downloads screen with On This Phone, Server Downloads and Download Later rows, and three Northern Signal episodes on the phone: one queued, one downloading at 26 percent and one saved on the device.",
  "/images/streamnest/android-profiles.jpg":
    "Android \"Who's watching?\" screen with Demo, Guest and Kids profiles, and Manage Profiles and Sign Out links.",
  "/images/streamnest/android-player.jpg":
    "The Android player in landscape playing the film Spring, with a back arrow, the title, skip back and forward 10 seconds, a pause button, a red progress bar with time remaining, and Speed and Fill controls.",
  // Nexus — Apple TV
  "/images/nexus/tv-home.jpg":
    "Nexus on Apple TV: \"Good afternoon, Demo\" with a grid of playlists and mixes (Late Night Drive focused), a Jump back in row, and an icon sidebar with the playing song's cover.",
  "/images/nexus/tv-now-playing.jpg":
    "Nexus Now Playing on Apple TV: a sunset cover on a violet backdrop, \"Playing from Late Night Drive\", \"Afterglow Drive\" by Velvet Meridian, a progress bar at 0:39, transport controls with a green pause button, a green heart and a queue button.",
  "/images/nexus/tv-library.jpg":
    "The Nexus Your Library screen on Apple TV on the Artists tab: a grid of eight round artist images, Velvet Meridian focused, beside an icon sidebar.",
  "/images/nexus/tv-pairing.jpg":
    "The Nexus Apple TV sign-in screen: the Nexus logo, \"Enter this code in the Nexus app on your phone\", a six-character code, \"Settings → Pair a TV\", an expiry countdown and a Change server button.",
  // Nexus — Apple Watch
  "/images/nexus/watch-library.png":
    "Apple Watch screen titled Your Library with a Liked Songs tile (17 songs) and a Recently Played list starting with \"Night Swim\" and \"Afterglow Drive\".",
  // Nexus — offline
  "/images/nexus/iphone-offline-downloading.jpg":
    "The Sunday Morning playlist on iPhone while it downloads: a circular progress badge at 54%, \"11 songs · 6 downloaded\", and green download marks next to the finished tracks.",
  "/images/nexus/iphone-offline-playlists.jpg":
    "Your Library on iPhone with no cellular signal or Wi-Fi, filtered to Playlists, with an orange \"Offline — showing downloaded music\" banner. Liked Songs, Focus Flow and Sunday Morning are listed, and \"Rainy Window\" plays in the mini player.",
  "/images/nexus/iphone-offline-now-playing.jpg":
    "Nexus Now Playing on iPhone with no connection: \"Rainy Window\" by Lowtide Radio from Focus Flow, a blue rain-on-window cover and a green downloaded badge next to the add button.",
  // Cat Countermeasure — detection (sample footage)
  "/images/cat-countermeasure/detect-poster.jpg":
    "A calico cat eating from a dark dish, outlined by an amber box labelled \"cat 0.71 TARGET\", with a grey status pill reading COOLDOWN.",
  "/images/cat-countermeasure/detect-person-hold.jpg":
    "Four cats eat along a white wall; a person's legs on the right are outlined in green and labelled \"person 0.74 SUPPRESS\", and the status pill reads \"HOLD \u00b7 person\".",
  "/images/cat-countermeasure/detect-cat-held.jpg":
    "A calico cat outlined in amber and labelled \"cat 0.63 TARGET\"; the status pill reads \"HOLD \u00b7 person 2.6s\" while the person countdown runs.",
  "/images/cat-countermeasure/detect-fire.jpg":
    "A calico cat outlined in amber and labelled \"cat 0.61 TARGET\"; the region of interest flashes orange-red and the status pill reads FIRE.",
  // Cat Countermeasure — CAD
  "/images/cat-countermeasure/cad-render.jpg":
    "Render of the stand on a black backdrop: a black 3D-printed base and tower holding a silver can, a servo arm over the nozzle, and a small camera board on a tilting mast at the front right.",
  "/images/cat-countermeasure/cad-render-three-quarter.jpg":
    "The same stand from the front left and slightly above: the tower and its slotted servo carriage behind the silver can, and the camera mast beside it.",
  "/images/dmaasd/android-home.jpg":
    "The native Android home screen welcomes a member and lists obituaries as cards with an illustrated portrait, name, years and age, above Home, Notifications and Settings tabs.",
  "/images/dmaasd/android-obituary.jpg":
    "An obituary on Android: an illustrated portrait, the name, years and age, then the memorial service date and hall with a Get Directions button.",
  "/images/dmaasd/android-services.jpg":
    "Further down the Android obituary: memorial and funeral service times and addresses, each with Get Directions, and the start of the printed flyer.",
  "/images/dmaasd/android-notifications.jpg":
    "The Android notifications list, with a new Annual Remembrance Gathering announcement above older notices about meal-train volunteers and a monthly meeting.",
  "/images/dmaasd/android-notification.jpg":
    "An announcement opened on Android: the gathering's details, a candle photo that opens full screen, and a voice message with a Play button.",
  "/images/dmaasd/android-settings.jpg":
    "Android settings for a member: edit information, preferences for notifications, sign-in and dark mode, sign out, delete account, and the app version 3.0.0.",
  "/images/dmaasd/home.jpg":
    "A list of obituary cards with illustrated portraits, names, years and ages, under a welcome heading.",
  "/images/dmaasd/obituary.jpg":
    "An obituary for Theodora Linwell, 1934–2026, age 92, with her memorial service date, place and a Get Directions button.",
  "/images/dmaasd/services.jpg":
    "Memorial and funeral service sections, each with date, time, location and a Get Directions button, above the memorial flyer.",
  "/images/dmaasd/flyer.jpg":
    "A cream memorial flyer reading \"In Loving Memory, Theodora Linwell, 1934 – 2026\" with service times, shown full screen with a Close button.",
  "/images/dmaasd/notifications.jpg":
    "A list of community announcements: Annual Remembrance Gathering (marked new), Meal Train Volunteers and Monthly Community Meeting.",
  "/images/dmaasd/notification-detail.jpg":
    "The Annual Remembrance Gathering announcement with an illustration of a lit candle and flowers, and a voice message player.",
  "/images/dmaasd/admin-manage.jpg":
    "Admin list of obituaries with review, edit, notify and delete buttons and a publish switch; one obituary is pending review.",
  "/images/dmaasd/admin-review.jpg":
    "A pending obituary's details and flyer with Approve and Deny buttons.",
  "/images/dmaasd/wizard-1.jpg":
    "Obituary wizard step 1 of 4: member code, first and last name, birth year and death year.",
  "/images/dmaasd/wizard-2.jpg":
    "Obituary wizard step 2 of 4: an illustrated portrait and a memorial flyer have been added.",
  "/images/dmaasd/wizard-3.jpg":
    "Obituary wizard step 3 of 4: the memorial service is on, with a date and location; the funeral service is off.",
  "/images/dmaasd/wizard-4.jpg":
    "Obituary wizard step 4 of 4: a review of personal information, photos and services, with a Submit button.",
  "/images/addis_tab/dashboard.jpg":
    "The native iOS merchant dashboard greets Selam and shows cards for total debt $1,798.75, 12 open tabs, 14 customers, $63.50 lent and $40.00 collected today, above a seven-day debt line chart.",
  "/images/addis_tab/customers.jpg":
    "The iOS customer list with a search field. Each row shows a customer's avatar, phone number, last transaction date, balance and an Owes or Settled badge.",
  "/images/addis_tab/customer-tab.jpg":
    "Hana Mekonnen's tab on iOS: a $86.25 balance, 47 transactions, customer for 7 months, a Record transaction button and her credits and payments, newest first.",
  "/images/addis_tab/record-credit.jpg":
    "Recording a $24.50 credit for Hana Mekonnen on iOS, with the note \"Groceries\" and a preview of her new balance going from $86.25 to $110.75, above a Save transaction button.",
  "/images/addis_tab/transaction-details.jpg":
    "A transaction's details on iOS: a $26.50 credit on December 12, 2026, with the customer, who recorded it, the business and the note \"Injera, 10 pieces\".",
  "/images/addis_tab/customer-dashboard.jpg":
    "The customer's own view on iOS: \"You owe $86.25\" on a purple card, a Make a payment button, 47 transactions and customer for 7 months.",
  "/images/addis_tab/web-dashboard.jpg":
    "The web app's dashboard at desktop width: a sidebar menu, cards for total debt $1,798.75, 12 open tabs, 14 customers, money lent and collected, a seven-day debt chart and recent activity.",
  "/images/addis_tab/web-customers.jpg":
    "The web app's customer table with search, sort, Owes and Settled filters, an Export menu and a New customer button. Each row shows phone, last transaction, status and balance.",
  "/images/addis_tab/web-customer-detail.jpg":
    "Hana Mekonnen's page in the web app: a $86.25 balance, 47 transactions, customer for 7 months and a table of her credits and payments with who recorded each one.",
  "/images/addis_tab/web-transactions.jpg":
    "The web app's transactions table across all customers, newest first, with each credit or payment's type, date and amount.",
  "/images/addis_tab/web-customer-home.jpg":
    "The customer's view of the web app: \"Hi, Hana\", $86.25 owed with a Make a payment button, 47 transactions, account age and recent transactions.",
  "/images/addis_tab/web-phone-dashboard.jpg":
    "The web app's dashboard on a phone-width screen, with stat cards for total debt, open tabs, customers, money lent and collected, and a bottom tab bar.",
  "/images/addis_tab/web-phone-customers.jpg":
    "The web app's customer list on a phone-width screen, with search, filters and each customer's balance.",
  "/images/addis_tab/web-phone-customer-detail.jpg":
    "Hana Mekonnen's tab in the web app on a phone-width screen, with her balance, a Record transaction button and her recent transactions.",
  "/images/addis_tab/web-phone-customer-home.jpg":
    "The customer's view of the web app on a phone-width screen: $86.25 owed, a Make a payment button and her recent transactions.",
  "/images/addis_tab/android-dashboard.jpg":
    "The native Android merchant dashboard greets Selam and shows cards for total debt $1,798.75, 12 open tabs, 14 customers, $63.50 lent and $40.00 collected today, and her own tab at $0.00, above a seven-day debt line chart.",
  "/images/addis_tab/android-customers.jpg":
    "The Android customer list with a search field. Each row shows a customer's avatar, phone number, last transaction date, balance and an Owes or Settled badge, with a New customer button.",
  "/images/addis_tab/android-customer-details.jpg":
    "Hana Mekonnen's tab on Android: a $86.25 balance, 47 transactions, customer for 7 months, a Record transaction button and her credits and payments, newest first.",
  "/images/addis_tab/android-add-transaction.jpg":
    "Recording a $24.50 credit for Hana Mekonnen on Android, with Credit selected, the note \"Groceries\", Camera and Library buttons for a receipt photo, and a Save transaction button.",
  "/images/addis_tab/android-transaction-details.jpg":
    "A transaction's details on Android: a $26.50 credit on December 12, 2026, with the customer, who recorded it, the business and the note \"Injera, 10 pieces\".",
  "/images/addis_tab/android-customer-dashboard.jpg":
    "The customer's own view on Android: \"You owe $86.25\" on a purple card, a Make a payment button, 47 transactions and customer for 7 months.",
  "/images/addis_restaurant/desktop-hero.jpg":
    "Desktop restaurant homepage hero with a dimmed food platter video background, the headline \"Delicious Food & Wonderful Eating Experience\" and two orange buttons.",
  "/images/addis_restaurant/desktop-menu.jpg":
    "Desktop menu in three columns, Breakfast, Lunch and Dinner, each listing dishes with descriptions and orange prices.",
  "/images/addis_restaurant/mobile-hero.jpg":
    "Mobile restaurant homepage with a dark food video background, the headline and \"View Our Menu\" and \"Order Online\" buttons.",
  "/images/addis_restaurant/mobile-menu.jpg":
    "Mobile breakfast menu on a soft cream background listing Ethiopian dishes with short descriptions and orange prices.",
  "/images/nexus/mac-home.jpg":
    "Nexus for Mac, dark theme: a sidebar with Home, Search, Liked Songs, Songs and Playlists, and a Home page reading \"Good afternoon\" with shortcut tiles, a Jump back in row, a Made for you row of mixes, and a player bar playing \"Night Swim\".",
  "/images/nexus/mac-library.jpg":
    "The Nexus Mac Songs page titled Library with 49 songs listed by cover, title, artist, album, a like heart and duration, a Shuffle Play button and a Recently Added sort. \"Night Swim\" is highlighted in green as playing.",
  "/images/nexus/mac-playlist.jpg":
    "The Nexus Mac playlist page for \"Late Night Drive\" (14 songs) with a sunset cover in a violet header, a green pause button, shuffle and pin controls, the track list with \"Night Swim\" playing, and the player bar.",
  "/images/nexus/mac-now-playing.jpg":
    "The Nexus Mac Now Playing sheet over the Library: a sunset cover, \"Night Swim\" by Velvet Meridian from Neon Tides, a seek bar at 2:46 of 3:20, transport controls and \"Playing from Late Night Drive\".",
  "/images/nexus/watch-now-playing.png":
    "Apple Watch Now Playing: a small sunset cover, \"Night Swim\" by Velvet Meridian, previous and next buttons around a green pause button with a progress ring, and 10-second skip buttons.",
  "/images/nexus/iphone-now-playing.jpg":
    "Nexus Now Playing on iPhone: \"Playing from Late Night Drive\", a large pink-and-violet sunset cover, \"Night Swim\" by Velvet Meridian, a seek bar at 0:47 and shuffle, previous, pause, next and repeat buttons.",
  "/images/nexus/iphone-home.jpg":
    "Nexus Home on iPhone: filter chips for All, Playlists, Made For You and Artists, shortcut tiles for Liked Songs and five playlists, a Made For You row of mixes, a Your top artists row of round artist images, and \"Night Swim\" in the mini player.",
  "/images/nexus/iphone-mix.jpg":
    "The Electronic Mix page on iPhone: a sunset cover, \"Based on your listening\", \"Made for you · 12 songs\", save, like and dislike buttons, a green play button and the track list with like hearts.",
  "/images/nexus/iphone-queue.jpg":
    "The Nexus queue on iPhone: \"Photosynthesis\" by Pollen Static playing in green, then a Next from Electronic Mix list of tracks with covers and durations, an Edit button, and Shuffle, Repeat and Timer at the bottom.",
  "/images/nexus/iphone-playlist-detail.jpg":
    "The Late Night Drive playlist on iPhone: a sunset cover tinting the header, \"Playlist · 14 songs\", download, pin and more buttons, shuffle and a green pause button, and the track list with \"Night Swim\" highlighted in green as playing.",
  "/images/nexus/iphone-library.jpg":
    "Your Library on iPhone: filter chips for Playlists, Artists, Albums and Downloaded, an Alphabetical sort, and a list of Liked Songs, All Songs, five playlists and an artist, with pinned and downloaded markers and \"Photosynthesis\" in the mini player.",
  "/images/nexus/watch-pairing.png":
    "Apple Watch sign-in screen: a green music note, \"Enter this code in Nexus on your iPhone\", a six-character code and \"Settings → Pair a device\".",
  "/images/nexus/reel-poster.jpg":
    "iPhone showing Nexus Now Playing: a teal-and-blue cover with a looping petal line drawing, \"Photosynthesis\" by Pollen Static marked as liked, a seek bar and playback controls.",
  "/images/nexus/continuity-poster.jpg":
    "An iPhone, an Apple Watch and an Apple TV screen on a dark violet backdrop: the dimmed phone shows Playback output set to Living Room, the Watch shows \"Night Swim\" by Velvet Meridian, and the TV shows Now Playing for \"Night Swim\".",
  "/images/addis_restaurant/mobile-food.jpg":
    "Mobile page showing a large photo of a server spooning food onto an injera platter, with the top of a second photo of colorful woven serving baskets below.",
  // Addis Market Time — iPhone
  "/images/time_tracker/clock.jpg":
    "Clock screen: \"Good afternoon, Selam\", a ring timer reading 2:57:04 on the clock, Break and Clock out buttons, a note that breaks and clocking out happen at Addis Market, tiles for today, this week and the pay period, and a bar chart of the week.",
  "/images/time_tracker/timesheet.jpg":
    "Timesheet for the pay period Dec 7 – Dec 13, 2026: 43:07 hours worked, with each day's shifts, their breaks, and in-progress or approved status.",
  "/images/time_tracker/team.jpg":
    "Manager Team tab: five of seven people working now with their start times, five shifts, clock-outs and time corrections to review, and last week closed automatically by the weekly close-out.",
  "/images/time_tracker/approvals.jpg":
    "Needs approval screen with an Approve all 4 shifts button and pending shifts for Sofia, Hana and Liya, each with Approve and Reject buttons.",
  "/images/time_tracker/location.jpg":
    "Work location settings: \"Only clock in and out at work\" turned on, with a note that breaks and clocking out also happen there, an address search, and a map with a circle around the store showing the allowed area.",
  "/images/time_tracker/dark.jpg":
    "The clock screen in dark theme, with the ring timer, Break and Clock out buttons, and today, this week and pay period tiles.",
  "/images/time_tracker/clock-out-request.jpg":
    "\"Ask to clock out\" form: a note that the employee is about 9.1 miles from Addis Market and must be there to clock out, the time they stopped working, and a reason, with Cancel and Send buttons.",
  "/images/time_tracker/clock-out-pending.jpg":
    "Clock screen after sending a clock-out request: a banner says the shift stays open until a manager approves clocking out at 2:28 PM, above the Break and Clock out buttons and the pay period tile.",
  // Addis Market Time — Android
  "/images/time_tracker/android-clock.jpg":
    "Android clock screen with a live shift timer, Break and Clock out buttons, and today, this week and pay period tiles.",
  "/images/time_tracker/android-timesheet.jpg":
    "Android timesheet for the pay period Dec 7 – Dec 13, 2026, with 43:07 hours worked and the day-by-day shifts.",
  "/images/time_tracker/android-team.jpg":
    "Android Team tab showing who is working now, five items to review and the weekly close-out.",
  "/images/time_tracker/widget-lock-screen.jpg":
    "iPhone lock screen with an \"On the clock\" widget showing a running shift timer of 2:57:37 and 43:07 hours this week, next to a circular timer widget.",
  "/images/time_tracker/widget-home.jpg":
    "iPhone home screen with a medium Addis Time widget: on the clock for 2:57:23 since 11:19 AM, with today and this week totals.",
  // Addis Market Time — website
  "/images/time_tracker/web-clock.jpg":
    "The website's Today page with an employee on the clock: a running shift timer, Break and Clock out buttons, today, this week and pay-period totals, a weekly hours chart and recent shifts.",
  "/images/time_tracker/web-team.jpg":
    "Website Team page: three of six people working now, 29 shifts and corrections to review, the weekly close-out with a Close now button, and each person's hours this pay period.",
  "/images/time_tracker/web-tour.jpg":
    "The website's guided tour: the screen is dimmed and the Working now card is spotlighted, with a callout reading \"Who's working\" and a Next button, step 8 of 14.",
  "/images/time_tracker/web-person.jpg":
    "A team member's page on the website: 11:16 hours worked this pay period, an Approve 1 pending shift button, a shift in progress and a pending shift with Approve and Reject.",
  "/images/time_tracker/web-approvals.jpg":
    "Website Needs approval page with an Approve all 28 shifts button, one time correction, and pending shifts for Marcus, Dawit and Hana with Approve and Reject buttons.",
  "/images/time_tracker/web-admin.jpg":
    "Owner-only Admin page on the website: activity log and integrity check, company rules, closed weeks, work location, timesheet CSV and printable summary exports, and undo for App Review changes.",
  // Addis Market online store
  "/images/addis_market/checkout.jpg":
    "Checkout page with contact details, free in-store pickup with the store's address and hours, an order note, and an order summary totaling $23.74 with tax.",
  "/images/addis_market/order-confirmation.jpg":
    "Order confirmation reading \"Thank you, Liya!\" for paid order #1008, with a pickup message and the items, subtotal, tax and total.",
  "/images/addis_market/cart-mobile.jpg":
    "Mobile cart with three items, quantity steppers and a checkout button.",
  "/images/addis_market/checkout-mobile.jpg":
    "Mobile checkout form with contact details, pickup information and the order summary.",
  "/images/addis_market/admin-dashboard.jpg":
    "Admin sales dashboard in practice mode: a Needs attention list of orders to prepare, sales, orders, average order and items sold against the previous 30 days, and a sales-by-day bar chart.",
  "/images/addis_market/admin-guide.jpg":
    "Guided walkthrough on the admin dashboard: a popover titled Totals, step 3 of 5, spotlights the sales, orders, average order and items sold cards, with Back and Next buttons.",
  "/images/addis_market/admin-guide-menu.jpg":
    "The admin Guide's \"How can we help?\" menu: a Practice with sample orders option and walkthroughs for finding your way around, handling an order, refunds, adding a product, prices and stock, and the dashboard.",
  "/images/addis_market/admin-refund.jpg":
    "Admin order #5060 with a status control and a refund form: amount, reason, a note to the customer that goes in the refund email, and an option to cancel and restock.",
  "/images/addis_market/admin-products.jpg":
    "Owner admin product list with tabs for the retail shop and wholesale, filters, and rows showing each product's photo, category, price, stock and visibility.",
  "/images/addis_market/admin-product-edit-variants.jpg":
    "Product editor's price and stock table: three color variants of a coffee set, each with a price, sale price, stock count and photo.",
  "/images/addis_market/admin-orders.jpg":
    "Admin order list filtered by status, with test orders awaiting payment, paid, fulfilled and cancelled.",
  "/images/addis_market/admin-order-detail.jpg":
    "Admin view of order #1004: a status control, the customer's contact details and pickup note, the items, and a link to view or refund the payment in Stripe.",
  "/images/addis_market/wholesale-gate.jpg":
    "Wholesale page asking for the wholesale password before showing prices.",
  "/images/addis_market/wholesale-catalog.jpg":
    "Unlocked wholesale catalog with 48 products, category filters including kilo spices, and items such as a woven mesob and clay coffee pots with wholesale prices.",
  "/images/addis_market/desktop-home.jpg":
    "Addis Market home page: a photo of coffee cherries being harvested behind the headline \"The Ethiopian market on El Cajon Blvd\", a product search box and store hours.",
  "/images/addis_market/desktop-shop.jpg":
    "Shop all page with 113 products, collection filters for spices, coffee ceremony, home, beauty and books, and a grid of products with prices.",
  "/images/addis_market/desktop-product.jpg":
    "Product page for a clay ytibesa incense burner from $12.99, with a photo gallery, a size picker, a quantity stepper and in-store pickup details.",
  "/images/addis_market/desktop-visit.jpg":
    "Visit page with the store's address, hours, parking and phone, Get directions and Call us buttons, a map, and the start of the community board.",
  "/images/addis_market/mobile-home.jpg":
    "Mobile home page with the hero headline, product search and the start of the Shop the market collections.",
  "/images/addis_market/mobile-shop.jpg":
    "Mobile shop page with a search box, collection chips and a two-column product grid.",
  "/images/addis_market/mobile-product.jpg":
    "Mobile product page for the ytibesa incense burner with photo thumbnails, the price and a size picker.",
  // Renascence Project website
  "/images/rp_reconnect/desktop-home.jpg":
    "Renascence Project home page: \"Reconnecting Community With Land And Provide Healing Through Action\" over a photo of the coastline, with a Support Our Work button.",
  "/images/rp_reconnect/desktop-mission.jpg":
    "Our Mission page headed \"Mission | Vision | Values\" over a wildflower-covered coastal bluff, with landscape photos below.",
  "/images/rp_reconnect/desktop-programs.jpg":
    "Programs page over a mountain landscape, with cards for Cultural Competency Trainings, Ethnoecology and Conservation, and Education and Community Collaboration.",
  "/images/rp_reconnect/desktop-partners.jpg":
    "Partners page with a fern and globe photo behind \"Our Partners\" and a feature card for the San Diego Bird Alliance.",
  "/images/rp_reconnect/desktop-founders.jpg":
    "Meet Our Founders page with a photo of community members arm in arm behind the heading \"Our Team\", and the start of the founders section.",
  "/images/rp_reconnect/desktop-volunteer.jpg":
    "Volunteer page over a sunset beach photo, thanking visitors for their interest, with Giving, Volunteering and Connecting cards and a sign-up form.",
  "/images/rp_reconnect/before-desktop-home.jpg":
    "The previous WordPress home page: a white header with the logo and menu, and the headline over a coastline photo with a small Support Our Work button.",
  "/images/rp_reconnect/mobile-home.jpg":
    "Mobile home page with the Kumeyaay-founded tagline, the headline over a coastline photo and a Support Our Work button.",
  "/images/rp_reconnect/mobile-programs.jpg":
    "Mobile programs page with the three program cards stacked below the heading.",
  "/images/rp_reconnect/mobile-partners.jpg":
    "Mobile partners page with the San Diego Bird Alliance card.",
}

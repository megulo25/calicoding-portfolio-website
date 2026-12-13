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
    "iPhone home screen with a featured film, a Continue Watching row with progress bars, and a My List row of posters.",
  "/images/streamnest/iphone-title-detail.jpg":
    "iPhone detail page for the series Northern Signal with Play First Episode, My List and Download to Device buttons, a synopsis and a list of episodes.",
  "/images/streamnest/iphone-player.jpg":
    "iPhone video player in portrait showing an animated mountain scene, with play/pause, skip buttons and a timeline.",
  "/images/streamnest/iphone-downloads.jpg":
    "iPhone downloads list: two episodes paused part-way with Resume buttons and four episodes saved on the device with Play buttons.",
  "/images/streamnest/iphone-search.jpg":
    "iPhone search for \"or\" with three results: Lowtide Harbor, Northern Signal and Orbit Nine, each marked In Library.",
  "/images/streamnest/iphone-profiles.jpg":
    "\"Who's watching?\" screen with three profiles: Demo, Guest and Kids.",
  // StreamNest — web admin
  "/images/streamnest/admin-library.jpg":
    "Web admin library view: a grid of titles with poster, year, number of files and size.",
  "/images/streamnest/admin-activity.jpg":
    "Web admin watch activity table with profile, title and episode, a progress bar with time watched, when, and an in progress or watched badge.",
  "/images/streamnest/admin-profiles.jpg":
    "Web admin profiles table with Demo, Guest and Kids, watch counts, last active and created dates, and rename, clear and delete actions.",
  // Nexus — Apple TV
  "/images/nexus/tv-home.jpg":
    "Nexus on Apple TV: a \"Good afternoon, Demo\" home screen with mixes and playlists in a grid and a Jump back in row.",
  "/images/nexus/tv-now-playing.jpg":
    "Nexus Now Playing on Apple TV: large album art, track and artist, a progress bar and playback controls on a purple backdrop.",
  "/images/nexus/tv-library.jpg":
    "Nexus library on Apple TV showing the Artists tab as a grid of round artist images.",
  "/images/nexus/tv-pairing.jpg":
    "Nexus Apple TV sign-in screen showing a six-character pairing code to enter in the iPhone app.",
  // Nexus — Apple Watch
  "/images/nexus/watch-library.png":
    "Nexus Apple Watch library with Liked Songs under Favorites and a Recently Played list.",
  // Nexus — offline
  "/images/nexus/iphone-offline-downloading.jpg":
    "Nexus playlist on iPhone with tracks downloading for offline listening, downloaded tracks marked with a green dot.",
  "/images/nexus/iphone-offline-playlists.jpg":
    "Nexus on iPhone with no connection, showing an offline banner and only the downloaded playlist.",
  "/images/nexus/iphone-offline-now-playing.jpg":
    "Nexus Now Playing on iPhone while offline, playing a downloaded track.",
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
  "/images/addis_tab/android-dashboard.jpg":
    "The native Android merchant dashboard: a daily debt chart, then cards for total debt, open tabs, the owner's own debt, customer count, amount loaned and amount paid, with week-over-week changes.",
  "/images/addis_tab/android-customers.jpg":
    "The Android customer list with a search field, each customer's name, phone number and balance, and a button to add a customer.",
  "/images/addis_tab/android-customer-details.jpg":
    "A customer's tab on Android: their photo, phone number and $86.25 balance, above a list of recent credits and payments.",
  "/images/addis_tab/android-add-transaction.jpg":
    "Recording a $24.50 credit on Android with a note, Credit and Payment options, and buttons to attach a receipt photo.",
  "/images/addis_tab/android-transaction-details.jpg":
    "A transaction's details on Android: business, owner, customer, amount, type, date and a note.",
  "/images/addis_tab/android-customer-dashboard.jpg":
    "The customer's own view on Android: their total debt, number of transactions and how long they've had the account.",
  "/images/addis_tab/dashboard.jpg":
    "Merchant dashboard with a seven-day debt bar chart and cards: total debt $1,798.75, open tabs 12, customers 14.",
  "/images/addis_tab/customers.jpg":
    "A searchable list of customers with phone numbers and balances.",
  "/images/addis_tab/record-credit.jpg":
    "A form filled in with a $24.50 credit, the note \"Groceries\" and a receipt photo thumbnail, above a Submit button.",
  "/images/addis_tab/customer-tab.jpg":
    "A customer's tab showing a $110.75 balance and recent transactions, with the new $24.50 credit at the top.",
  "/images/addis_tab/receipt.jpg":
    "A full-screen photo of a paper receipt from Demo Market listing grocery items and a total of $24.50.",
  "/images/addis_tab/customer-notification.jpg":
    "The customer's phone shows a \"New Transaction at Demo Market\" notification for $24.50 over her dashboard showing total debt $110.75.",
  "/images/addis_restaurant/desktop-hero.jpg":
    "Desktop restaurant homepage hero with a dimmed food platter video background, the headline \"Delicious Food & Wonderful Eating Experience\" and two orange buttons.",
  "/images/addis_restaurant/desktop-menu.jpg":
    "Desktop menu in three columns, Breakfast, Lunch and Dinner, each listing dishes with descriptions and orange prices.",
  "/images/addis_restaurant/mobile-hero.jpg":
    "Mobile restaurant homepage with a dark food video background, the headline and \"View Our Menu\" and \"Order Online\" buttons.",
  "/images/addis_restaurant/mobile-menu.jpg":
    "Mobile breakfast menu on a soft cream background listing Ethiopian dishes with short descriptions and orange prices.",
  "/images/nexus/mac-home.jpg":
    "Nexus for Mac: a sidebar and a Home page reading \"Good morning\", with rows of album cards for Jump back in, Made for you and Recently added, and a player bar at the bottom.",
  "/images/nexus/mac-library.jpg":
    "The Nexus Mac library: songs listed with cover, title, artist, album, a like heart and duration, with the playing track highlighted in green.",
  "/images/nexus/mac-playlist.jpg":
    "The Nexus Mac playlist page for \"Late Night Drive\" with a green play button, shuffle and favorite controls and the track list.",
  "/images/nexus/mac-now-playing.jpg":
    "The Nexus Mac Now Playing sheet: a large sunset cover, \"Night Swim\" by Velvet Meridian, a seek bar and transport controls.",
  "/images/nexus/watch-now-playing.png":
    "Apple Watch Now Playing: a small sunset cover, \"Afterglow Drive\" by Velvet Meridian, a progress bar, previous, pause and next buttons.",
  "/images/addis_restaurant/mobile-food.jpg":
    "Mobile page showing a large photo of a server spooning food onto an injera platter, with the top of a second photo of colorful woven serving baskets below.",
  // Addis Market Time — iPhone
  "/images/time_tracker/clock.jpg":
    "Clock screen: \"Good afternoon, Selam\", a ring timer reading 2:57:09 on the clock, Break and Clock out buttons, today, this week and until-overtime totals, and a bar chart of the week.",
  "/images/time_tracker/timesheet.jpg":
    "Timesheet for the pay period Nov 23 – Nov 29: 27:42 hours worked, all regular, with each day's shifts marked in progress, pending or approved.",
  "/images/time_tracker/team.jpg":
    "Manager Team tab: five of seven people working now with their start times, six shifts to review, and last week closed automatically by the weekly close-out.",
  "/images/time_tracker/approvals.jpg":
    "Needs approval screen with an Approve all 5 shifts button and pending shifts for Sofia, Dawit and Yonas, each with Approve and Reject buttons.",
  "/images/time_tracker/location.jpg":
    "Work location settings: \"Only clock in at work\" turned on, an address search, and a map with a circle around the store showing the allowed area.",
  "/images/time_tracker/dark.jpg":
    "The clock screen in dark theme, with the ring timer, Break and Clock out buttons and weekly totals.",
  // Addis Market Time — Android
  "/images/time_tracker/android-clock.jpg":
    "Android clock screen with a live shift timer, Break and Clock out buttons and the week's hours.",
  "/images/time_tracker/android-timesheet.jpg":
    "Android timesheet for the current pay period with total, regular and overtime hours and the day-by-day shifts.",
  "/images/time_tracker/android-team.jpg":
    "Android Team tab showing who is working now, shifts to review and the weekly close-out.",
  "/images/time_tracker/widget-lock-screen.jpg":
    "iPhone lock screen with an \"On the clock\" widget showing a running shift timer of 3:01:31 and 35:40 of 40 hours this week, next to a circular progress widget.",
  "/images/time_tracker/widget-home.jpg":
    "iPhone home screen with a medium Addis Time widget: on the clock for 2:58:22 since 9:46 AM, with today, this week and until-overtime totals.",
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

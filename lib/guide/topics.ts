import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import {
  ArrowsLeftRightIcon,
  BellIcon,
  ChartBarIcon,
  ClockCounterClockwiseIcon,
  GearIcon,
  MagnifyingGlassIcon,
  PlugIcon,
  PlusCircleIcon,
  RepeatIcon,
  SignatureIcon,
  SignInIcon,
  WarningOctagonIcon,
  WrenchIcon,
} from "@phosphor-icons/react/ssr";
import type { RoleName } from "@/lib/auth/session";

// The content of the public guide (/guide). Keep it in step with the app: when a workflow,
// screen, rule or role permission changes, update the topic that describes it here (see
// CLAUDE.md). Wording follows the UI's own labels so readers can find what's described.
//
// Inline `**text**` renders bold: use it for the names of buttons, menus, tabs and fields.

/** Who a section applies to. `recipient` is someone issued equipment, who may have no account. */
export type GuideAudience = RoleName | "recipient";

export interface GuideSection {
  /** Anchor id, unique within its topic. */
  id: string;
  title: string;
  /** Omit when everyone who can open the topic's screens can do this. */
  who?: GuideAudience[];
  intro?: string;
  /** Numbered steps. */
  steps?: string[];
  /** Rules and things worth knowing, as a bulleted list. */
  notes?: string[];
}

export interface GuideTopic {
  slug: string;
  title: string;
  /** One sentence, shown on the overview card and under the title. */
  summary: string;
  icon: PhosphorIcon;
  who: GuideAudience[];
  sections: GuideSection[];
}

export const AUDIENCE_LABELS: Record<GuideAudience, string> = {
  admin: "Admin",
  asset_manager: "Asset manager",
  viewer: "Viewer",
  recipient: "Recipient",
};

const EVERYONE: GuideAudience[] = ["admin", "asset_manager", "viewer"];
const MANAGERS: GuideAudience[] = ["admin", "asset_manager"];

export const guideTopics: GuideTopic[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    summary:
      "Signing in, managing your password and finding your way around the app.",
    icon: SignInIcon,
    who: EVERYONE,
    sections: [
      {
        id: "accounts",
        title: "Getting an account",
        intro:
          "There's no self sign-up. An admin creates your account with your work email, a starting password, your role and your department, then shares the password with you.",
      },
      {
        id: "sign-in",
        title: "Signing in",
        steps: [
          "Open the app and select **Sign in**.",
          "Enter your email and password, then select **Sign in**.",
          "You land on the dashboard, or on the page you were trying to open before you signed in.",
        ],
        notes: [
          "Sessions last 8 hours. After that you're asked to sign in again.",
          "If an admin deactivates your account or changes your role, it takes effect on your next click.",
        ],
      },
      {
        id: "apps-hub",
        title: "Opening the app from the Apps Hub",
        intro:
          "If ICT has given you access in the Apps Hub, **IT Assets** in its sidebar opens this app inside the Hub and signs you in, with no password.",
        notes: [
          "You still need an account here, and your role here decides what you can do. Without one you see **No account here yet**: ask ICT to set it up.",
          "If you see **Sign-in link expired**, reload the page in the Apps Hub.",
          "Signing in with your password at this app's own address keeps working.",
        ],
      },
      {
        id: "passwords",
        title: "Changing or resetting your password",
        steps: [
          "To change it, open the user menu (your initial, top right) and choose **Change password**.",
          "If you've forgotten it, select **Forgot password?** on the sign-in page and enter your email. A reset link is emailed to you if the account exists.",
          "An admin can also set a new password for you from **Settings → Users**.",
        ],
        notes: [
          "Changing or resetting a password signs that account out everywhere else.",
          "Passwords must be at least 8 characters.",
        ],
      },
      {
        id: "around",
        title: "Finding your way around",
        notes: [
          "The sidebar holds **Dashboard**, **Assets**, **Issue forms** (admins and asset managers), **Reports** and **Settings** (admins). On phones and small tablets it opens from the menu button at the top left.",
          "On desktop, press **/** or select the bar at the top to open quick actions: jump to a page or start a common task.",
          "Press **D** anywhere, or use the sun/moon button, to switch between light and dark themes.",
          "The bell shows your notifications. The back arrow in the top bar returns to the previous page.",
          "Signing out (user menu → **Sign out**) returns you to the homepage.",
        ],
      },
    ],
  },
  {
    slug: "finding-assets",
    title: "Finding and viewing assets",
    summary:
      "Search, filter and sort the asset list, and read an asset's full record.",
    icon: MagnifyingGlassIcon,
    who: EVERYONE,
    sections: [
      {
        id: "list",
        title: "The asset list",
        steps: [
          "Open **Assets** from the sidebar.",
          'Search by tag, name, serial number, **Invoice number**, owner, owner email, **Staff number** or specifications (such as "i7" or "Office 2019"), or narrow the list with the status, category, department, location, condition, **Acquired as**, **Warranty** and **Specifications** filters.',
          "Select a column heading to sort by it. Select it again to reverse the order, and a third time to go back to the default.",
          "Use the columns menu to choose which columns show, and **Export** to download the filtered list to Excel.",
          "Select any row to open that asset.",
        ],
        notes: [
          "Viewers only see assets in their own department. Admins and asset managers see every department.",
          "**Clear filters** resets the filters but keeps your sort.",
          "The **Acquired as** filter offers **New**, **Refurbished** and **Not recorded** (assets where nobody has set it). The **Acquired as** column is hidden by default: turn it on from the columns menu.",
          "The **Warranty** filter offers **In warranty** (expiry today or later), **Expired** and **Not recorded**.",
          "The **Specifications** filter lists every **RAM**, **Storage**, **Processor** and **Operating system** option, plus **Not recorded** under each to find assets with nothing chosen. Options in the same list widen the match (8GB or 16GB); options from different lists narrow it (16GB and Intel Core i7).",
        ],
      },
      {
        id: "detail",
        title: "An asset's record",
        intro:
          "The asset page shows its status and condition, owner, location, purchase and warranty details, and these tabs:",
        notes: [
          "**Overview**: the asset's details.",
          "**Accessories**: chargers, bags and other items that go with it.",
          "**Audit Log**: every change ever made to it, who made it and when.",
          "**Attachments**: invoices, photos and other files.",
          "**Maintenance**: past and scheduled repairs, services and inspections.",
          "**Issue Forms** (admins and asset managers): the equipment issue forms sent for it.",
        ],
      },
      {
        id: "labels",
        title: "Printing a QR label",
        steps: [
          "On the asset page, select **Print label**.",
          "Print the page. The QR code opens the asset's record when scanned with a phone camera (after signing in).",
        ],
      },
    ],
  },
  {
    slug: "registering-assets",
    title: "Registering assets",
    summary:
      "Add assets one at a time or in bulk from Excel, with accessories and attachments.",
    icon: PlusCircleIcon,
    who: MANAGERS,
    sections: [
      {
        id: "new",
        title: "Adding a single asset",
        who: MANAGERS,
        steps: [
          "Go to **Assets** and select **New asset** (or use quick actions).",
          "Fill in the asset tag, name, category, location, department, condition and status. Procurement details (**Vendor**, **Invoice number**, purchase date and cost, warranty expiry), depreciation and owner details are optional but feed the reports and alerts.",
          "Optionally pick the asset's **RAM**, **Storage**, **Processor** and **Operating system** under **Specifications** (each list is managed in **Settings → Specifications**), and add anything they don't cover, such as the Office version or screen size, under **Other details**. Leave a list on **Not recorded** when it doesn't apply.",
          "Under **Procurement**, pick a **Warranty period** (6, 12, 24 or 36 months, or **Custom…** for any number of months or years) to have **Warranty expiry** calculated from the **Purchase date**, or keep **Enter date manually** and pick the date yourself.",
          "Under **Condition & status**, optionally set **Acquired as** to **New** or **Refurbished**. Leave it on **Not recorded** if you don't know.",
          "Under Assignment, optionally record the owner's **Staff number** and the **Date assigned**. The specifications and Staff number prefill the asset's issue forms.",
          "Optionally add an image and accessories, then save.",
        ],
        notes: [
          "Asset tags must be unique.",
          "With a **Warranty period** chosen, **Warranty expiry** can't be edited: it's the purchase date plus the period, on the same day of the month (or the month's last day when it's shorter), and it follows any change to the purchase date. Only the expiry date is saved. When you edit an asset whose expiry is a whole number of months after its purchase date, that period is selected again; otherwise the form opens on **Enter date manually**.",
          "Several assets can share one **Invoice number**, since a single supplier invoice often covers more than one item.",
          "**Date assigned** can't be in the future. Left blank, it's filled in with the date of issue of the first issue form the owner acknowledges.",
          "Status defaults to **In storage**, or **Active** once you set an owner. You can pick any other status except **Disposed**, which only the dispose action sets.",
          "Creating the asset writes the first entry in its audit log. If you set an owner who has an account, they're notified.",
        ],
      },
      {
        id: "import",
        title: "Importing from Excel",
        who: MANAGERS,
        steps: [
          "Go to **Assets → Import** and select **Download template**.",
          "Fill in one asset per row on the template's Assets sheet. Its Instructions sheet explains each column and the allowed values.",
          "Choose the file and select **Check file**. Every row is checked and any problems are listed by row and column.",
          "Fix the problems in Excel, save, and select **Check again**. When the whole file passes, review the preview and select **Import**.",
        ],
        notes: [
          "It's all or nothing: nothing is saved until every row passes.",
          "Asset tags must be new, not already in the system and not repeated within the file.",
          "Each row needs an owner: an assigned user's email (someone with an account) or an owner name, not both.",
          "**RAM**, **Storage**, **Processor**, **Operating system** and **Other details** are optional columns. Pick the first four from their dropdowns (the options in **Settings → Specifications**). A file made from an older template, with a single **Specifications** column, is turned away: download a fresh template and move the values across.",
          "**Acquired as** is an optional column: **New**, **Refurbished** or blank.",
          "**Staff number** and **Date assigned** are optional too. Use them to carry over who has each asset and since when from an existing register.",
          "The template keeps serial, model, invoice and staff numbers as text, so leading zeros like 00123 stay. When pasting from another workbook, use **Paste Values** so the template's formatting isn't replaced.",
          "Images, attachments and accessories aren't imported. Add them on each asset afterwards.",
          "Imported assets don't send assignment notifications.",
        ],
      },
      {
        id: "edit",
        title: "Editing, accessories and attachments",
        who: MANAGERS,
        notes: [
          "**Edit** on the asset page changes any detail. Owner, location and department changes are logged the same way as a transfer.",
          "Saving the edit form replaces every detail with what the form shows, so a field you empty is cleared. If someone changed the asset after you opened the form (a transfer or status change, say), reload first, or saving will put back the old values.",
          "Changing the owner, department or condition, or marking the asset lost or stolen, voids an issue form still waiting for a signature.",
          "Each accessory is tracked on its own, with a tag such as **ACC-00001**. The asset's **Accessories** tab lists each one with its serial number and condition. Accessories can't be changed while the asset is disposed, lost or stolen.",
          "To choose particular accessories, select **Edit accessories** on the **Accessories** tab. Under **Add from stock**, choose a **Type**, then the **Item** (the oldest in stock is selected first), and select **Add**. Remove one with its **×**. Nothing changes until you select **Save accessories** and confirm.",
          "The edit form sets accessories by type and quantity instead, taking the oldest in stock. Either way, only items in stock (in storage, not in bad or worse condition) can be added: if there aren't enough, you're told how many are in stock, and you **Receive stock** first (see **Accessories**). Removing one returns it to stock.",
          "Upload and remove files from the **Attachments** tab.",
          "Disposed assets can't be edited.",
        ],
      },
    ],
  },
  {
    slug: "assigning-and-transferring",
    title: "Assigning and transferring",
    summary:
      "Give an asset to someone, or move it between people, departments and locations.",
    icon: ArrowsLeftRightIcon,
    who: MANAGERS,
    sections: [
      {
        id: "transfer",
        title: "Transferring an asset",
        who: MANAGERS,
        steps: [
          "Open the asset and choose **Actions → Transfer** (also in the row menu on the asset list).",
          "Choose the new owner: a **System user** (someone with an account) or **External / no login** (a name and optional email).",
          "When the owner changes, check the new owner's **Staff number** (filled in from their other assets or issue forms when there is one) and, if you know it, the **Date assigned**.",
          "Change the location, department and **Status** as needed, then save. Any combination can change in one transfer.",
        ],
        notes: [
          "Each changed field is written to the audit log with its old and new values.",
          "A new owner never keeps the previous owner's staff number or date assigned. Left blank, **Date assigned** is filled in with the date of issue of the first issue form they acknowledge.",
          "**Status** is optional, for example **In storage** when the asset comes back to the IT store. Lost, stolen and disposed aren't offered: use **Change status** or **Dispose** for those.",
          "Accessories move with the asset.",
          "The new owner is told by email (and in the app, if they have an account). The previous owner is told it was unassigned, and you get an emailed receipt of what changed and who was told.",
        ],
      },
      {
        id: "after",
        title: "Recording the handover",
        who: MANAGERS,
        intro:
          "For a laptop, phone or other equipment someone takes away, follow the transfer with an equipment issue form, so the recipient confirms what they received.",
        notes: ["See **Equipment issue forms** for how."],
      },
    ],
  },
  {
    slug: "accessories",
    title: "Accessories",
    summary:
      "Receive accessory stock, track each item by its tag, and see where it is.",
    icon: PlugIcon,
    who: MANAGERS,
    sections: [
      {
        id: "receive",
        title: "Receiving stock",
        who: MANAGERS,
        intro:
          "Chargers, mice, bags and other accessories are received into stock before they can be added to an asset.",
        steps: [
          "Open **Accessories** in the sidebar and choose **Receive stock**.",
          "Choose the **Accessory type** (it shows how many are in stock now) and the **Quantity**.",
          "Optionally enter **Serial numbers**: press Enter after each one (or a comma), scan them with a barcode scanner, or paste a column from a spreadsheet. Each becomes a numbered pill, and they go to the new items in that order; items without one have no serial.",
          "Fill in the **Condition**, **Vendor**, **Invoice number**, **Purchase date**, **Unit cost** and **Warranty expiry** that the delivery shares, then confirm. As on the asset form, a **Warranty period** calculates the expiry from the purchase date.",
        ],
        notes: [
          "Each item gets its own tag, such as **ACC-00012**, and goes into storage, ready to add to an asset.",
          "Click a serial to change it, or press Backspace in the empty box to change the last one. The × removes it. A serial typed twice isn't added, and serials beyond the **Quantity** show in red until you remove them or raise the quantity.",
          "A serial number can only be on one accessory.",
          "Retired types can't be received. An admin reactivates them under **Settings → Accessory types**.",
        ],
      },
      {
        id: "import",
        title: "Importing from Excel",
        who: MANAGERS,
        steps: [
          "Go to **Accessories → Import** and select **Download template**.",
          "Fill in one item per row on the template's Accessories sheet: three chargers are three rows. Its Instructions sheet explains each column.",
          "Choose the file and select **Check file**. Every row is checked and any problems are listed by row and column.",
          "Fix the problems in Excel, save, and select **Check again**. When the whole file passes, review the preview and select **Import**.",
        ],
        notes: [
          "It's all or nothing: nothing is saved until every row passes.",
          "**Type** and **Condition** are required. Serial numbers are optional, but can't already be on another accessory or appear twice in the file.",
          "Every imported item gets the next tag and goes into storage. Add items to an asset from the asset's **Accessories** tab.",
          "Retired types can't be imported. An admin reactivates them under **Settings → Accessory types**.",
        ],
      },
      {
        id: "list",
        title: "Finding accessories",
        who: MANAGERS,
        notes: [
          "The **Accessories** list shows every item with its status, condition, the asset it's on, and its vendor and invoice.",
          "**In stock** shows the items that can be added to an asset now: in storage and not in bad or worse condition. **On an asset** shows the ones attached.",
          "Search by tag, serial, invoice, type or asset tag, and filter by **Type**, **Status**, **Condition** and **Vendor**.",
          "**Export** downloads the filtered list as an Excel file, every page of it, with a **Stock by type** sheet.",
          "Open an item to see its purchase details and **History**: when it was received, every asset it was added to or removed from, and every change.",
        ],
      },
      {
        id: "edit",
        title: "Editing an accessory",
        who: MANAGERS,
        notes: [
          "**Edit** on the accessory's page changes its serial number, status, condition, vendor and purchase details. Each change is kept in its history.",
          "While it's on an asset, its status follows the asset. To change it, remove it from the asset first.",
          "**Active** means on an asset, so it isn't offered for an accessory in storage: add it to an asset instead.",
          "Setting an accessory's condition to bad or worse, or its status to anything but **In storage**, takes it out of stock.",
        ],
      },
      {
        id: "delete",
        title: "Deleting an accessory",
        who: ["admin"],
        notes: [
          "**Delete** is for an accessory received by mistake. It leaves the list and stock, and its history is kept.",
          "An accessory on an asset can't be deleted: remove it from the asset first. One that's lost or thrown away is recorded by changing its status instead.",
        ],
      },
    ],
  },
  {
    slug: "issue-forms",
    title: "Equipment issue forms",
    summary:
      "Hand over equipment with a form the recipient acknowledges or disputes online.",
    icon: SignatureIcon,
    who: [...MANAGERS, "recipient"],
    sections: [
      {
        id: "issue",
        title: "Issuing a form",
        who: MANAGERS,
        steps: [
          "Make sure the asset is **Active** or **Reserved**. An owner without a system account needs an email address: if the asset has none, type it on the form.",
          "Open the asset and choose **Actions → Issue form**. The form opens on its own page.",
          "Check the prefilled details: make, model, **Specifications**, the owner's email and **Payroll no.** Choose the head of department under **Approved by**, and add remarks if needed.",
          "Choose **Send form**. The owner gets an emailed link to review and acknowledge the form, and the head of department and you are copied. You're taken back to the asset's **Issue Forms** tab, where the new form is listed.",
        ],
        notes: [
          "Forms are numbered EIF-000001, EIF-000002 and so on.",
          "The form lists the asset's accessories by type and quantity, with the serial numbers of any that have one.",
          "**Specifications** starts as one line made from the asset's **Processor**, **RAM**, **Storage**, **Operating system** and **Other details**, for example \"Intel Core i5, 16GB RAM, 512GB SSD, Windows 11 Pro\". While the asset has none recorded, it comes from the asset's last form (or its notes). Changing it changes this form only: to change the asset's specifications, edit the asset.",
          "**Payroll no.** comes from the asset's **Staff number**, or while that's blank, from this person's last form.",
          "When the owner acknowledges the form, the asset takes its details wherever it has none of its own: **Staff number** from the payroll number, **Date assigned** set to the form's date of issue, and, for an owner without a system account, the email the form was sent to. A value already there (from an import, an edit, or an earlier form signed by the same owner) is kept, and a form that's voided before it's signed changes nothing on the asset.",
          "If you change the **Payroll no.** or (for an owner without a system account) the **Owner's email** so it no longer matches the asset, a note under the field shows the asset's value. Tick **Also update the asset once signed** to replace it when the owner signs; you're asked to confirm before the form is sent. Left unticked, the asset keeps its own value. If someone edits that field on the asset before the form is signed, their edit is kept.",
          "An asset can only have one pending form at a time. Re-send or void it before issuing another.",
          "The list of heads of department comes from the requisitions system. If that system can't be reached, the last list fetched is used.",
          "If the email fails, the form stays open: re-send it, or download the PDF and hand it over.",
        ],
      },
      {
        id: "follow-up",
        title: "Following up",
        who: MANAGERS,
        notes: [
          "The asset's **Issue Forms** tab, and **Issue forms** in the sidebar (every form across all assets, with **Export**), show each form's status.",
          "The link stays open for 14 days from the latest send. Unsigned forms get reminders 3 and 7 days after sending.",
          "**Re-send email** sends the link again and restarts the 14 days. It can't be used more than once a minute.",
          "**Void form** cancels a pending form with a reason. Disposing of an asset, or marking it lost or stolen, voids its open form automatically.",
          "Issuing a new form for an asset that already has a signed one supersedes the old one. If the details haven't changed since it was signed, choose a re-issue reason (replacement equipment, lost copy, correction or other).",
          "**Download PDF** gives a printable copy of any form.",
        ],
      },
      {
        id: "statuses",
        title: "What each status means",
        notes: [
          "**Pending**: sent and waiting for a signature.",
          "**Acknowledged**: the recipient signed it.",
          "**Disputed**: the recipient reported a problem. Their reason is shown, and you're notified.",
          "**Voided**: cancelled by an admin or asset manager, or by a status change.",
          "**Superseded**: a later form replaced this signed one.",
          "**Expired**: the link closed after 14 days without a signature.",
        ],
      },
      {
        id: "recipient",
        title: "If you've been issued equipment",
        who: ["recipient"],
        intro:
          "You don't need an account. Everything happens from the emailed link.",
        steps: [
          "Open the link in the email titled “Please acknowledge your IT equipment”.",
          "Check the equipment, its details and the terms.",
          "If everything is right, add any comments, type your full name exactly as it appears on the form, tick the confirmation box and submit. You're emailed a signed copy as a PDF.",
          "If something is wrong (the details are incorrect or you didn't receive the equipment), choose **Report a problem**, explain what's wrong and send it. The ICT team follows up.",
        ],
        notes: [
          "The link works for 14 days. If it has expired, ask the ICT team to re-send it.",
        ],
      },
    ],
  },
  {
    slug: "status-and-condition",
    title: "Status and condition",
    summary:
      "Record what state an asset is in, and what happens when that changes.",
    icon: RepeatIcon,
    who: MANAGERS,
    sections: [
      {
        id: "statuses",
        title: "Asset statuses",
        notes: [
          "**Active**: in use, assigned or in general circulation.",
          "**In storage**: spare stock, not deployed.",
          "**Reserved**: set aside for someone, not handed over yet.",
          "**In repair**: away for maintenance.",
          "**Lost** / **Stolen**: missing, unresolved. Recovered assets go back to active.",
          "**Disposed**: sold, scrapped, donated or written off. This is final.",
          "Admins can add other statuses in **Settings → Statuses**.",
        ],
      },
      {
        id: "change-status",
        title: "Changing status",
        who: MANAGERS,
        steps: [
          "Open the asset and choose **Actions → Change status**.",
          "Pick the new status, add a note and save.",
        ],
        notes: [
          "You can change the **Condition** in the same step, for example **Beyond repair** and **worse** together.",
          "A note is required when marking an asset lost or stolen.",
          "Marking an asset lost or stolen lists its accessories under **Accessories still in hand**. Tick any you still have: they go back to stock. The rest stay on the asset, unchanged, and are still there if it's recovered. If it's disposed instead, the disposal asks what happens to them.",
          "**Disposed** isn't offered here. Use **Dispose** so the disposal is recorded properly.",
          "Lost, stolen and disposed assets can't have an issue form, and any open form is voided.",
        ],
      },
      {
        id: "change-condition",
        title: "Changing condition",
        who: MANAGERS,
        steps: [
          "Choose **Actions → Change condition**, pick the new condition and save.",
        ],
        notes: [
          "You can change the **Status** in the same step, for example **bad** and **Faulty** together. Lost, stolen and disposed aren't offered: use **Change status** or **Dispose** for those.",
          "Condition (good, fair, bad, worse, or whatever your admin has set up) is separate from status. An asset in bad condition can still be active.",
          "Admins manage the list in **Settings → Conditions**.",
        ],
      },
    ],
  },
  {
    slug: "maintenance",
    title: "Maintenance",
    summary:
      "Schedule and log repairs, services and inspections, and keep status in step.",
    icon: WrenchIcon,
    who: MANAGERS,
    sections: [
      {
        id: "log",
        title: "Logging maintenance",
        who: MANAGERS,
        steps: [
          "Open the asset's **Maintenance** tab and select **Log maintenance**.",
          "Choose the type (**Repair**, **Service** or **Inspection**), the scheduled date, the vendor if any, and notes.",
          "Select **Start** when work begins, and **Mark completed** when it's done.",
        ],
      },
      {
        id: "status",
        title: "How it affects the asset's status",
        notes: [
          "Starting a **repair** sets the asset to **In repair** automatically. Completing the last open repair restores its previous status.",
          "For a **service** or **inspection** you're asked whether to set the asset to in repair on start, and whether to restore its status on completion.",
          "Completion never moves an asset back into lost, stolen or disposed.",
          "Logging maintenance on its own doesn't change the status.",
        ],
      },
      {
        id: "due",
        title: "Due and overdue maintenance",
        notes: [
          "When scheduled maintenance reaches its date without being started, admins, asset managers and whoever scheduled it get a **Maintenance due** notification.",
        ],
      },
    ],
  },
  {
    slug: "disposal",
    title: "Disposal and deletion",
    summary: "Retire an asset for good, or remove a record entered by mistake.",
    icon: WarningOctagonIcon,
    who: MANAGERS,
    sections: [
      {
        id: "dispose",
        title: "Disposing of an asset",
        who: MANAGERS,
        steps: [
          "Open the asset and choose **Actions → Dispose**.",
          "Enter the disposal date, method (sold, scrapped, donated, lost, stolen or other), disposal value and notes, and attach supporting paperwork if you have it.",
          "If the asset has accessories, choose what happens to them under **Accessories**: **Return to stock** (the default) puts them back in storage for other assets; **Dispose of with the asset** keeps them listed on the asset, marked disposed.",
          "Confirm. You're recorded as the approver.",
        ],
        notes: [
          "Disposal is final: the asset becomes read-only and drops out of active dashboards and reports.",
          "Its history is kept, and it appears in the **Disposal register** report.",
        ],
      },
      {
        id: "delete",
        title: "Deleting a record",
        who: ["admin"],
        intro:
          "**Actions → Delete (data-entry correction)** is only for records created by mistake, such as a duplicate. Never use it to retire a real asset.",
        notes: [
          "The asset disappears from every list and search. The record is kept for audit purposes but can't be reached in the app.",
        ],
      },
    ],
  },
  {
    slug: "dashboard-and-reports",
    title: "Dashboard and reports",
    summary:
      "See the fleet at a glance and export registers for finance and audit.",
    icon: ChartBarIcon,
    who: EVERYONE,
    sections: [
      {
        id: "dashboard",
        title: "The dashboard",
        notes: [
          "**Total assets** counts the assets still in the fleet, with disposed assets shown apart (**+ N disposed**). **In storage** counts assets ready to issue.",
          "Totals by status, category, department and location. Every category, department and location is listed, including those with no assets, and a long list scrolls inside its card. A location or category inside another is shown with its parent, e.g. **Sarit › Server Room**. Click a card or a bar to open the matching assets.",
          "Assets added and disposed per month, asset age and refresh due.",
          "Assets in repair (every asset whose status is **In repair**, with its open repair or service if there is one), warranties expiring soon and recent activity.",
          "A list that shows only its first few rows says so: **View all** opens the full list, or **Showing X of Y** gives the total.",
          "Viewers see their own department only. **Refresh** reloads the figures.",
        ],
      },
      {
        id: "specifications-dashboard",
        title: "Specifications on the dashboard",
        intro:
          "The **Specifications** tab, next to **Assets**, shows what the fleet is made of. Disposed assets are left out, and viewers see their own department only.",
        notes: [
          "**Assets**, **Specifications recorded** (at least one of RAM, storage, processor or operating system) and **None recorded**.",
          "One card each for **RAM**, **Storage**, **Processor** and **Operating system**, listing the options in use and **Not recorded**. Click a bar or tile to open those assets.",
          "Use **Category** to narrow it, for example to laptops, so phones don't count towards **Not recorded** under **Processor**.",
        ],
      },
      {
        id: "categories-dashboard",
        title: "Categories on the dashboard",
        intro:
          "The **Categories** tab, next to **Specifications**, breaks each category down in four tables. Viewers see their own department only.",
        notes: [
          "**Status by category**: how many assets of each category have each status, disposed included.",
          "**Condition by category**, **New or refurbished by category** (from **Acquired as**, with **Not recorded** for assets where it isn't set) and **Warranty by category** (**In warranty** when the expiry is today or later, **Expired**, or **Not recorded**). These three leave disposed assets out.",
          "Each table has a **Total** column and row. A category with no assets in a column shows **0**. Click any other number to open exactly those assets on **Assets**.",
          "Use **Category** to narrow the tables to some categories. On a narrow screen a table scrolls sideways, with the category names kept in view.",
        ],
      },
      {
        id: "issue-forms-dashboard",
        title: "Issue forms on the dashboard",
        who: MANAGERS,
        intro:
          "Admins and asset managers also see **Issue forms** and **Accessories** tabs under the dashboard heading. The **Issue forms** tab shows:",
        notes: [
          "**Awaiting signature**, **Disputed** and **Expired links**: click one to open those forms in the issue forms register. **Awaiting signature** also counts forms whose email failed.",
          "**Signed this month**, with last month's count beside it.",
          "**Median time to sign**: from raising a form to its signature, over the last 12 months, and how many were signed before the first reminder (3 days).",
          "Forms by status, forms issued vs signed per month, and forms by department (voided and superseded forms left out).",
          "**Waiting longest to sign** lists pending forms, oldest first, with their reminders; **Open disputes** lists disputed forms not yet replaced, with the reason given. Click a row to open the form.",
        ],
      },
      {
        id: "accessories-dashboard",
        title: "Accessories on the dashboard",
        who: MANAGERS,
        intro: "The **Accessories** tab shows:",
        notes: [
          "**In stock** and **On an asset**: click one to open those items in the Accessories list.",
          "**Low-stock types**: how many types are at or below their reorder level. Click it to jump to the stock levels.",
          "**Stock value**: the unit costs of the items in stock added up, with how many have no cost recorded.",
          "**Stock vs reorder level**: each active type's stock as a bar, with a tick at its reorder level. Low types are marked **Low**. Click a type to open its items in stock.",
          "Items by status and by condition, and items received and added to assets per month. Click a slice or bar to open the matching items.",
        ],
      },
      {
        id: "reports",
        title: "Excel reports",
        intro: "Open **Reports** and download any of these:",
        notes: [
          "**Asset register**: every asset with its full details. For a filtered subset, filter on the Assets page and use **Export** there.",
          "**Audit trail**: every recorded change, optionally between two dates.",
          "**Disposal register** (admins and asset managers): disposed assets with method, value, approver and date.",
          "**Depreciation summary** (admins and asset managers): current book value using straight-line depreciation, floored at salvage value. Assets missing a purchase date, cost or useful life are listed with a note.",
          "**Issue form register** (admins and asset managers): every equipment issue form with its asset, recipient, status and dates. For a filtered subset, filter on the Issue forms page and use **Export** there.",
          "**Accessories register** (admins and asset managers): every accessory item with its type, serial number, status, condition, the asset it's on and its purchase details, and a **Stock by type** sheet showing each type's stock, items on assets and reorder level, with low types marked. For a filtered subset, filter on the Accessories page and use **Export** there.",
          "Viewers' exports include their own department only.",
        ],
      },
    ],
  },
  {
    slug: "notifications",
    title: "Notifications",
    summary: "What you're alerted about, in the app and by email.",
    icon: BellIcon,
    who: EVERYONE,
    sections: [
      {
        id: "what",
        title: "What triggers a notification",
        notes: [
          "An asset is assigned to you, taken off you, or changed while it's yours (moved, updated, sent for maintenance, disposed).",
          "A warranty is about to expire (admins and asset managers, at each configured look-ahead window).",
          "Scheduled maintenance is due (admins, asset managers and whoever scheduled it).",
          "An accessory type's stock falls to its reorder level or below (admins and asset managers). It's sent once, as soon as it happens; after the type is restocked above its level, the next drop sends a new one. Opening it shows that type's items in stock.",
          "An issue form you're involved with is acknowledged, disputed or expires.",
          "When you make a change that affects someone else's asset, you get an emailed receipt of what changed and who was told.",
        ],
      },
      {
        id: "reading",
        title: "Reading them",
        notes: [
          "The bell in the top bar shows the latest. Open **Notifications** for the full list, and mark them read one by one or all at once.",
          "Most notifications are also emailed. If you have several waiting, they're combined into one email.",
          "Warranty and maintenance checks run once a day.",
        ],
      },
    ],
  },
  {
    slug: "administration",
    title: "Administration",
    summary:
      "Manage users, roles and the lists the asset register is built on.",
    icon: GearIcon,
    who: ["admin"],
    sections: [
      {
        id: "users",
        title: "Users and roles",
        who: ["admin"],
        steps: [
          "Go to **Settings → Users** and select **New User**.",
          "Enter their full name, email, role, department and a starting password (at least 8 characters), then share the password with them securely.",
          "Edit a user to change their role or department, or set a new password.",
          "Deactivate someone who leaves instead of deleting them. They're signed out at once and their history is kept. Reactivate them at any time.",
        ],
        notes: [
          "**Admin**: everything, including users and settings.",
          "**Asset manager**: every asset action, in every department.",
          "**Viewer**: read-only, own department only. Give viewers a department, or they'll see no assets.",
        ],
      },
      {
        id: "lists",
        title: "Lookup lists",
        who: ["admin"],
        intro:
          "Under **Settings** you manage the lists that the asset form and filters use:",
        notes: [
          "**Categories** and **Locations**: nested lists (for example site → building → floor → room).",
          "**Departments**, **Vendors**, **Conditions** and **Statuses**.",
          "**Specifications**: four lists, **RAM**, **Storage**, **Processor** and **Operating system**, each with its own **Add** button. Names must be unique within a list, ignoring case. Each option shows how many assets use it (select the count to see them on **Assets**), and **Sort order** sets where it appears in lists and filters. Renaming an option changes it on every asset that uses it.",
          "**Accessory types**: the kinds of accessory you stock and attach to assets. Set a **Reorder level** to have a type flagged **Low** when its stock falls to that number or below, and to alert admins and asset managers when it does. A type with items on record can't be deleted, only retired.",
          "Entries already in use can't be removed, so existing records stay valid.",
        ],
      },
    ],
  },
  {
    slug: "audit-log",
    title: "Audit log",
    summary:
      "See every change to assets, accessories, users and settings, and every sign-in, in one place.",
    icon: ClockCounterClockwiseIcon,
    who: ["admin"],
    sections: [
      {
        id: "reading",
        title: "Reading the audit log",
        who: ["admin"],
        intro:
          "Select **Audit log** in the sidebar. Every event is listed newest first, with **When**, the **Event**, the **Record** it happened to, the **Change** and who it was **Performed by**.",
        notes: [
          "It covers asset and accessory history, users (created, edited, **Deactivated**, **Reactivated**, **Password set by an admin**), every **Settings** list, and sign-ins: **Signed in**, **Sign-in failed**, **Password changed**, **Password reset requested** and **Password reset**.",
          "Select the arrow at the end of a row to see the old and new values, any note, the IP address of a sign-in, and a link to the record. A deleted settings entry or user keeps the details it had when it was deleted.",
          "Issue-form events the recipient acted on show **Recipient**, and expired forms show **System**, rather than the person who sent the form.",
          "A failed sign-in with an email that has no account shows **Unknown**. New passwords are never recorded, only that one was set.",
          "Events on assets and accessories that have since been deleted stay listed, marked **Asset deleted** or **Accessory deleted**.",
        ],
      },
      {
        id: "filtering",
        title: "Searching, filtering and exporting",
        who: ["admin"],
        steps: [
          "Search by asset or accessory tag, name, email, value, note or person, then select **Search**.",
          "Narrow the list with **Record** (Asset, Accessory, User, Settings, Sign-in), **Event**, **Performed by** and the **From** and **To** dates. **Clear filters** resets them.",
          "Use the counts above the list as quick filters: **All events**, **Failed sign-ins** and **Deletions**. They count under your other filters, and show how many people acted.",
          "Select **Export** to download exactly what's filtered, every page of it, as an Excel workbook.",
        ],
        notes: [
          "Only admins can open the audit log. The **Audit trail** export under **Reports** stays available to every role, for asset changes only.",
        ],
      },
    ],
  },
];

export function findGuideTopic(slug: string): GuideTopic | undefined {
  return guideTopics.find((t) => t.slug === slug);
}

# Waldeinsamkeit — static website

A standalone HTML/CSS/JavaScript recreation inspired by the public WordPress site:
https://waldeinsamkeit91.wordpress.com/

## Preview locally
Open `index.html` in a browser. For a local server, run:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Publish with GitHub Pages
1. Create a new GitHub repository, for example `waldeinsamkeit`.
2. Upload all files and folders in this project (keep `assets/` beside the HTML files).
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select `main` and `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. Your URL will look like `https://YOUR-USERNAME.github.io/waldeinsamkeit/`.

## Customize
- Edit page content in the `.html` files.
- Replace image URLs in the HTML and `assets/style.css` with your own image files.
- Update the menu in each HTML page if you add/remove sections.
- Change colours and typography in `assets/style.css`.

## Notes
- This is a static website: no server or database is required.
- The newsletter form is a front-end demo and does not collect or send email addresses.
- Music links open the original Apple Music playlists. Travel albums open on WordPress.
- The current photos are illustrative remote Unsplash images, not copied WordPress media.
- Some original WordPress features (comments, subscriptions, account widgets) require a backend and are not included.

# cached-commit-date

Get the date of the latest git commit of your files, for example to show when a post of your website was modified.

> **New in version 1.0:** Getting the dates of many files is much faster, because git is called only once for all files, instead of once per file. For a website with 750 pages and 3,900 commits, it takes less than a second instead of about a minute, like for older versions of the package. See how to [upgrade from version 0.5](#upgrade-from-version-05).

The package is perfectly suited for the build process of Static Site Generators (SSG), like for example [11ty](#use-with-11ty).

See the [changelog](https://github.com/ulfschneider/cached-commit-date/blob/master/CHANGELOG.md) for what is new in each version.

## Install

```sh
npm install cached-commit-date
```

The package requires Node.js 20.19 or later, and git. It has no dependencies.

## Use

```js
import { commitDate } from 'cached-commit-date'

const date = commitDate('./posts/2020-07-04-learn-eleventy-from-scratch.md')
// a Date, like 2021-05-23T10:01:41.000Z, or null
```

- The path can be absolute, or relative to the current working directory.
- For a folder, you get the date of the latest commit that changed something inside of it.
- You get `null` if the file does not exist, is not committed, or is not in a git repository. No error is thrown.
- The date is the author date of the commit. Git keeps it when you rebase or amend a commit.

## Clear the cache

The first call reads the dates of all files in the repository and keeps them. The following calls only look them up. To get the dates of commits you have made since then, clear the cache:

```js
import { clearCache } from 'cached-commit-date'

clearCache()
```

This is only needed when your program keeps running, for example with a development server.

## Use with 11ty

Add the modification date to all pages, in the file `eleventyComputed.js` of your [global data folder](https://www.11ty.dev/docs/data-global/):

```js
import { commitDate } from 'cached-commit-date'

export default {
  modifiedDate: (data) => commitDate(data.page.inputPath) ?? data.page.date
}
```

Pages that are not committed yet get the date of the page. Show the date in a template with `{{ modifiedDate }}`.

To see new commits while `eleventy --serve` is running, clear the cache before each build, in your `eleventy.config.js`:

```js
import { clearCache } from 'cached-commit-date'

export default function (eleventyConfig) {
  eleventyConfig.on('eleventy.before', () => clearCache())
}
```

11ty can also [read dates from git](https://www.11ty.dev/docs/dates/) by itself, with `date: git Last Modified`. But this replaces the date of the page, which is often the date of publishing. With cached-commit-date, you have both.

## All files have the same date

Then your build server probably fetches only the latest commit. The dates need the complete history. For GitHub Actions, set `fetch-depth`:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0
```

## Upgrade from version 0.5

1. Make sure you use Node.js 20.19 or later, and install the new version:

   ```sh
   npm install cached-commit-date@latest
   ```

2. Your code works like before, also with `require`. You can change it to `import`:

   ```diff
   -const ccd = require('cached-commit-date')
   +import { commitDate } from 'cached-commit-date'

   -const date = ccd.commitDate('./post.md')
   +const date = commitDate('./post.md')
   ```

3. If your program keeps running while you commit new files, call `clearCache()` to get their dates. Before, this was only needed for files that had a date already.

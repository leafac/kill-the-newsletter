import util from "node:util";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import fs from "node:fs/promises";
import fsCallback from "node:fs";
import crypto from "node:crypto";
import stream from "node:stream";
import server from "@radically-straightforward/server";
import * as serverTypes from "@radically-straightforward/server";
import sql, { Database } from "@radically-straightforward/sqlite";
import html, { HTML } from "@radically-straightforward/html";
import css from "@radically-straightforward/css";
import javascript from "@radically-straightforward/javascript";
import * as utilities from "@radically-straightforward/utilities";
import * as node from "@radically-straightforward/node";
import * as caddy from "@radically-straightforward/caddy";
import cryptoRandomString from "crypto-random-string";
import * as smtpServer from "smtp-server";
import PostalMime from "postal-mime";
import { DOMParser } from "linkedom";

export type Application = {
  version: string;
  commandLineArguments: {
    values: {
      type: "initialize" | "webServer" | "emailServer" | "backgroundJobWorker";
      port: undefined | string;
    };
    positionals: string[];
  };
  userConfiguration: {
    hostname: string;
    systemAdministratorEmail: string | undefined;
    tls: { key: string; certificate: string };
    dataDirectory: string;
    environment: "production" | "development";
    hstsPreload?: boolean;
    extraCaddyfile?: string;
  };
  applicationConfiguration: {
    ports: number[];
  };
  database: Database;
  webServer: undefined | ReturnType<typeof server>;
  layout: ({
    request,
    response,
    head,
    body,
  }: {
    request: serverTypes.Request<{}, {}, {}, {}, {}>;
    response: serverTypes.Response;
    head: HTML;
    body: HTML;
  }) => HTML;
  partials: {
    feed: ({
      feed,
      feedEntries,
    }: {
      feed: {
        publicId: string;
        title: string;
        icon: string | null;
        emailIcon: string | null;
      };
      feedEntries: {
        id: number;
        publicId: string;
        createdAt: string;
        author: string | null;
        title: string;
        content: string;
      }[];
    }) => HTML;
  };
  types: {
    states: {
      Feed: {
        feed: {
          id: number;
          publicId: string;
          title: string;
          icon: string | null;
          emailIcon: string | null;
        };
      };
    };
  };
  emailServer: undefined | smtpServer.SMTPServer;
};

const application = {} as Application;
application.version = "2.1.3";
application.commandLineArguments = util.parseArgs({
  options: {
    type: { type: "string" },
    port: { type: "string" },
  },
  allowPositionals: true,
}) as Application["commandLineArguments"];
application.userConfiguration = (
  await import(
    url.pathToFileURL(
      path.resolve(application.commandLineArguments.positionals[0]),
    ).href
  )
).default;
application.userConfiguration.dataDirectory ??= path.resolve("./data/");
await fs.mkdir(application.userConfiguration.dataDirectory, {
  recursive: true,
});
application.userConfiguration.environment ??= "production";
application.applicationConfiguration =
  {} as Application["applicationConfiguration"];
application.applicationConfiguration.ports = Array.from(
  {
    length:
      application.userConfiguration.environment === "development"
        ? 1
        : os.availableParallelism(),
  },
  (value, index) => 18000 + index,
);
application.database = new Database(
  path.join(
    application.userConfiguration.dataDirectory,
    "kill-the-newsletter.db",
  ),
);
if (application.commandLineArguments.values.type === "webServer")
  application.webServer = server({
    port: Number(application.commandLineArguments.values.port),
    csrfProtectionExceptionPathname: new RegExp(
      "^/feeds/(?<feedPublicId>[A-Za-z0-9]+)/websub$",
    ),
  });
application.partials = {} as Application["partials"];

utilities.log(
  "KILL THE NEWSLETTER!",
  "START",
  application.commandLineArguments.values.type,
  ...(application.commandLineArguments.values.type === "initialize"
    ? [application.version, `https://${application.userConfiguration.hostname}`]
    : []),
  application.commandLineArguments.values.port ?? "",
);
process.once("beforeExit", () => {
  utilities.log(
    "KILL THE NEWSLETTER!",
    "STOP",
    application.commandLineArguments.values.type,
    application.commandLineArguments.values.port ?? "",
  );
});

application.layout = ({ request, response, head, body }) => {
  css`
    @import "@radically-straightforward/javascript/static/index.css";
    @import "@fontsource-variable/roboto-flex/slnt.css";
    @import "bootstrap-icons/font/bootstrap-icons.css";

    input[type="text"],
    button {
      background-color: light-dark(
        var(--color--slate--10),
        var(--color--slate--0)
      );
      padding: var(--size--0-25rem) var(--size--0-5rem);
      border: var(--border-width--1px) solid
        light-dark(var(--color--slate--6), var(--color--slate--4));
      border-radius: var(--border-radius--0-25rem);
      transition-property: var(--transition-property--colors);
      transition-duration: var(--transition-duration--150ms);
      transition-timing-function: var(
        --transition-timing-function--ease-in-out
      );
      &:focus-within {
        border-color: light-dark(
          var(--color--blue--5),
          var(--color--blue--5)
        );
      }
    }

    button {
      cursor: pointer;
    }

    a {
      cursor: pointer;
      text-decoration: underline;
      color: light-dark(var(--color--blue--5), var(--color--blue--5));
      transition-property: var(--transition-property--colors);
      transition-duration: var(--transition-duration--150ms);
      transition-timing-function: var(
        --transition-timing-function--ease-in-out
      );
      &:hover,
      &:focus-within {
        color: light-dark(var(--color--blue--6), var(--color--blue--6));
      }
      &:active {
        color: light-dark(var(--color--blue--4), var(--color--blue--4));
      }
    }

    h2 {
      font-weight: var(--font-weight--700);
    }

    hr {
      border-bottom: var(--border-width--1px) solid
        light-dark(var(--color--slate--8), var(--color--slate--2));
    }

    small {
      font-size: var(--font-size--0-75rem);
      line-height: var(--font-size--0-75rem--line-height);
      font-weight: var(--font-weight--700);
      color: light-dark(var(--color--slate--5), var(--color--slate--5));
    }
  `;

  javascript`
    import * as javascript from "@radically-straightforward/javascript/static/index.mjs";
    import * as utilities from "@radically-straightforward/utilities";
  `;

  return html`
    <!doctype html>
    <html
      css="${css`
        color-scheme: light dark;
      `}"
    >
      <head>
        <meta
          name="description"
          content="Convert email newsletters into Atom feeds"
        />
        <meta name="version" content="${application.version}" />
        <link rel="stylesheet" href="/${caddy.staticFiles["index.css"]}" />
        <script src="/${caddy.staticFiles["index.mjs"]}"></script>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, interactive-widget=resizes-content"
        />
        $${head}
      </head>
      <body
        css="${css`
          font-family: "Roboto Flex Variable", var(--font-family--sans-serif);
          font-size: var(--font-size--0-875rem);
          line-height: var(--font-size--0-875rem--line-height);
          color: light-dark(var(--color--black), var(--color--white));
          background-color: light-dark(
            var(--color--white),
            var(--color--black)
          );
          padding: var(--size--1rem) var(--size--1rem);
        `}"
      >
        $${(() => {
          const flash = request.getFlash?.();
          return typeof flash === "string"
            ? html`
                <div
                  key="flash"
                  css="${css`
                    color: light-dark(
                      var(--color--green--2),
                      var(--color--green--8)
                    );
                    background-color: light-dark(
                      var(--color--green--10),
                      var(--color--green--0)
                    );
                    width: max-content;
                    max-width: min(
                      calc(100% - var(--size--2rem)),
                      var(--size--24rem)
                    );
                    padding: var(--size--0-25rem) var(--size--0-5rem);
                    border: var(--border-width--1px) solid
                      light-dark(
                        var(--color--green--6),
                        var(--color--green--4)
                      );
                    border-radius: var(--border-radius--0-25rem);
                    margin: var(--size--0rem) auto;
                    box-shadow: var(--box-shadow--3);
                    position: fixed;
                    top: var(--size--2rem);
                    left: var(--size--0-5rem);
                    right: var(--size--0-5rem);
                    z-index: var(--z-index--flash);
                  `}"
                  javascript="${javascript`
                    await utilities.sleep(5 * 1000);
                    this.remove();
                  `}"
                >
                  $${flash}
                </div>
              `
            : html``;
        })()}
        <div
          key="${request.URL.pathname}"
          css="${css`
            max-width: var(--size--36rem);
            margin: var(--size--0rem) auto;
            display: flex;
            flex-direction: column;
            gap: var(--size--1rem);
          `}"
        >
          <div>
            <div
              css="${css`
                font-size: var(--font-size--1-125rem);
                line-height: var(--font-size--0-875rem--line-height);
                font-weight: var(--font-weight--700);
              `}"
            >
              <a
                href="/"
                css="${css`
                  text-decoration: none;
                  &:not(:hover, :focus-within, :active) {
                    color: light-dark(var(--color--black), var(--color--white));
                  }
                  display: inline-flex;
                  gap: var(--size--0-5rem);
                `}"
              >
                <div>
                  <i class="bi bi-envelope-fill"></i> <i
                    class="bi bi-arrow-right"
                    > </i
                  ><i class="bi bi-rss-fill"></i>
                </div>
                <div>Kill the Newsletter!</div>
              </a>
            </div>
            <div>
              <small>Convert email newsletters into Atom feeds</small>
            </div>
          </div>
          $${body}
        </div>
      </body>
    </html>
  `;
};

application.partials.feed = ({ feed, feedEntries }) =>
  html`<?xml version="1.0" encoding="utf-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <id>urn:kill-the-newsletter:${feed.publicId}</id>
      <link
        rel="self"
        href="https://${
          application.userConfiguration.hostname
        }/feeds/${feed.publicId}.xml"
      />
      <link
        rel="hub"
        href="https://${
          application.userConfiguration.hostname
        }/feeds/${feed.publicId}/websub"
      />
      $${
        typeof feed.icon === "string" || typeof feed.emailIcon === "string"
          ? html`<icon
              >${
                feed.icon ??
                feed.emailIcon ??
                (() => {
                  throw new Error();
                })()
              }</icon
            >`
          : html``
      }
      <updated
        >${feedEntries[0]?.createdAt ?? "2000-01-01T00:00:00.000Z"}</updated
      >
      <title>${feed.title}</title>
      $${feedEntries.map(
        (feedEntry) => html`
          <entry>
            <id>urn:kill-the-newsletter:${feedEntry.publicId}</id>
            <link
              rel="alternate"
              type="text/html"
              href="https://${
                application.userConfiguration.hostname
              }/feeds/${feed.publicId}/entries/${feedEntry.publicId}.html"
            />
            $${application.database
              .all<{
                publicId: string;
                type: string;
                length: number;
                name: string;
              }>(
                sql`
                  select
                    "feedEntryEnclosures"."publicId" as "publicId",
                    "feedEntryEnclosures"."type" as "type",
                    "feedEntryEnclosures"."length" as "length",
                    "feedEntryEnclosures"."name" as "name"
                  from "feedEntryEnclosures"
                  join "feedEntryEnclosureLinks" on
                    "feedEntryEnclosureLinks"."feedEntry" = ${feedEntry.id} and
                    "feedEntryEnclosures"."id" = "feedEntryEnclosureLinks"."feedEntryEnclosure";
                `,
              )
              .map(
                (feedEntryEnclosure) => html`
                  <link
                    rel="enclosure"
                    type="${feedEntryEnclosure.type}"
                    length="${String(feedEntryEnclosure.length)}"
                    href="https://${
                      application.userConfiguration.hostname
                    }/files/${feedEntryEnclosure.publicId}/${feedEntryEnclosure.name}"
                  />
                `,
              )}
            <published>${feedEntry.createdAt}</published>
            <updated>${feedEntry.createdAt}</updated>
            <author>
              <name>${feedEntry.author ?? "Kill the Newsletter!"}</name>
              <email
                >${feedEntry.author ?? "kill-the-newsletter@leafac.com"}</email
              >
            </author>
            <title>${feedEntry.title}</title>
            <content type="html">
              ${feedEntry.content}
              ${html`
                <hr />
                <p>
                  <small>
                    <a
                      href="https://${
                        application.userConfiguration.hostname
                      }/feeds/${feed.publicId}"
                      >Kill the Newsletter! feed settings</a
                    >
                  </small>
                </p>
              `}
            </content>
          </entry>
        `,
      )}
    </feed>`;

application.webServer?.push({
  method: "GET",
  pathname: "/",
  handler: (request, response) => {
    response.send(
      application.layout({
        request,
        response,
        head: html`<title>Kill the Newsletter!</title>`,
        body: html`
          <div
            key="feeds/post"
            type="form"
            method="POST"
            action="/feeds"
            css="${css`
              display: flex;
              gap: var(--size--0-5rem);
              @media (max-width: 400px) {
                flex-direction: column;
              }
            `}"
          >
            <input
              type="text"
              name="title"
              placeholder="Feed title…"
              required
              maxlength="200"
              autofocus
              css="${css`
                flex: 1;
              `}"
            />
            <div><button type="submit">Create feed</button></div>
          </div>
          <p>
            <small>
              <a href="https://leafac.com">By Leandro Facchinetti</a> |
              <a href="https://github.com/leafac/kill-the-newsletter">Source</a
              > |
              <a
                href="mailto:kill-the-newsletter@leafac.com?${new URLSearchParams(
                  {
                    subject: "Report issue",
                    body: "Please describe the circumstances under which you reached the issue, including any information that may be relevant, for example, browser version, operating system version, and so forth:",
                  },
                )
                  .toString()
                  .replaceAll("+", "%20")}"
                >Report Issue</a
              > | <a href="https://patreon.com/leafac">Patreon</a> ·
              <a href="https://paypal.me/LeandroFacchinettiEU">PayPal</a> ·
              <a href="https://github.com/sponsors/leafac">GitHub Sponsors</a>
            </small>
          </p>
          <hr />
          <div>
            <h2>How does Kill the Newsletter! work?</h2>
            <p>
              Create a feed with the form above and Kill the Newsletter!
              provides you with an email address and an Atom feed. Emails that
              are received at that address are turned into entries in that feed.
              Sign up to a newsletter with that address and use your feed reader
              to subscribe to that feed.
            </p>
          </div>
          <div>
            <h2>How do I confirm my newsletter subscription?</h2>
            <p>
              In most cases when you subscribe to a newsletter the newsletter
              publisher sends you an email with a confirmation link. Kill the
              Newsletter! converts that email into a feed entry as usual, so it
              appears in your feed reader and you may follow the confirmation
              link from there. Some newsletter publishers want you to reply to
              an email using the address that subscribed to the newsletter.
              Unfortunately Kill the Newsletter! doesn’t support this scenario,
              but you may contact the newsletter publisher and ask them to
              verify you manually. As a workaround, some people have had success
              with signing up for the newsletter using their regular email
              address and setting up a filter to forward the emails to Kill the
              Newsletter!
            </p>
          </div>
          <div>
            <h2>
              Why can’t I subscribe to a newsletter with my Kill the Newsletter!
              email?
            </h2>
            <p>
              Some newsletter publishers block Kill the Newsletter!. You may
              contact them to explain why using Kill the Newsletter! is
              important to you and ask them to reconsider their decision, but
              ultimately it’s their content and their choice of who has access
              to it and by what means. As a workaround, some people have had
              success with signing up for the newsletter using their regular
              email address and setting up a filter to forward the emails to
              Kill the Newsletter!
            </p>
          </div>
          <div>
            <h2>How do I share a Kill the Newsletter! feed?</h2>
            <p>
              You don’t. The feed includes the identifier for the email address
              and anyone who has access to it may unsubscribe you from your
              newsletters, send you spam, and so forth. Instead of sharing a
              feed, you may share Kill the Newsletter! itself and let people
              create their own Kill the Newsletter! feeds. Kill the Newsletter!
              has been designed this way because it plays better with newsletter
              publishers, who may, for example, get statistics on the number of
              subscribers who use Kill the Newsletter!. Note that Kill the
              Newsletter! itself doesn’t track users in any way.
            </p>
          </div>
          <div>
            <h2>Why are old entries disappearing?</h2>
            <p>
              Entries older than one month are deleted. In addition to that,
              when Kill the Newsletter! receives an email it may delete older
              entries to keep the feed under a size limit, because some feed
              readers don’t support feeds that are too big.
            </p>
          </div>
          <div>
            <h2>Why isn’t my feed updating?</h2>
            <p>
              Send an email to the address that corresponds to your Kill the
              Newsletter! feed and wait a few minutes. If the email shows up on
              your feed reader, then the issue must be with the newsletter
              publisher and you should contact them. Otherwise, please
              <a
                href="mailto:kill-the-newsletter@leafac.com?${new URLSearchParams(
                  {
                    subject: "Feed isn’t updating",
                    body: "Have you tried sending an email to the address that corresponds to your Kill the Newsletter! feed and waited a few minutes then checked your feed reader? If the email showed up, then the issue is somewhere else (for example, email forwarding filters) and you don’t need to report this issue to Kill the Newsletter! If the email didn’t show up, then please report the issue, preferably including the address to the inbox in question:",
                  },
                )
                  .toString()
                  .replaceAll("+", "%20")}"
                >report the issue to us</a
              >.
            </p>
          </div>
          <div>
            <h2>How do I delete my Kill the Newsletter! feed?</h2>
            <p>
              At the end of each feed entry there’s a link to manage the Kill
              the Newsletter! feed settings, including deleting it.
            </p>
          </div>
          <div>
            <h2>
              I’m a newsletter publisher and I saw some people subscribing with
              Kill the Newsletter!. What is this?
            </h2>
            <p>
              Think of Kill the Newsletter! as an email provider like Gmail, but
              the emails get delivered through Atom feeds for people who prefer
              to read with feed readers instead of email. Also, consider
              providing your content through an Atom feed—your readers will
              appreciate it.
            </p>
          </div>
        `,
      }),
    );
  },
});

application.webServer?.push({
  method: "POST",
  pathname: "/feeds",
  handler: (
    request: serverTypes.Request<{}, {}, {}, { title: string }, {}>,
    response,
  ) => {
    if (
      typeof request.body.title !== "string" ||
      request.body.title.trim() === "" ||
      request.body.title.length > 200
    )
      throw "validation";
    const feed = application.database.get<{
      publicId: string;
    }>(
      sql`
        select * from "feeds" where "id" = ${
          application.database.run(
            sql`
              insert into "feeds" ("publicId", "title")
              values (
                ${cryptoRandomString({
                  length: 40,
                  characters: "abcdefghijklmnopqrstuvwxyz0123456789",
                })},
                ${request.body.title}
              );
            `,
          ).lastInsertRowid
        };
      `,
    )!;
    if (request.headers.accept === "application/json")
      response.setHeader("Content-Type", "application/json").send(
        JSON.stringify({
          feedId: feed.publicId,
          email: `${feed.publicId}@${application.userConfiguration.hostname}`,
          feed: `https://${
            application.userConfiguration.hostname
          }/feeds/${feed.publicId}.xml`,
        }),
      );
    else response.redirect!(`/feeds/${feed.publicId}`);
  },
});

application.webServer?.push({
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)(?:$|/|\\.xml$)"),
  handler: (
    request: serverTypes.Request<
      { feedPublicId: string },
      {},
      {},
      {},
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (typeof request.pathname.feedPublicId !== "string") return;
    request.state.feed = application.database.get<{
      id: number;
      publicId: string;
      title: string;
      icon: string | null;
      emailIcon: string | null;
    }>(
      sql`
        select "id", "publicId", "title", "icon", "emailIcon"
        from "feeds"
        where "publicId" = ${request.pathname.feedPublicId};
      `,
    );
    if (request.state.feed === undefined) return;
    response.setHeader("X-Robots-Tag", "none");
  },
});

application.webServer?.push({
  method: "GET",
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)$"),
  handler: (
    request: serverTypes.Request<
      {},
      {},
      {},
      {},
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (request.state.feed === undefined) return;
    response.send(
      application.layout({
        request,
        response,
        head: html`
          <title>${request.state.feed.title} · Kill the Newsletter!</title>
        `,
        body: html`
          <div>
            <h2>${request.state.feed.title}</h2>
            <p>Subscribe to a newsletter with the following email address:</p>
            <div
              css="${css`
                display: flex;
                gap: var(--size--0-5rem);
                @media (max-width: 400px) {
                  flex-direction: column;
                }
              `}"
            >
              <input
                type="text"
                value="${request.state.feed.publicId}@${
                  application.userConfiguration.hostname
                }"
                readonly
                css="${css`
                  flex: 1;
                `}"
                javascript="${javascript`
                  this.onclick = () => {
                    this.select();
                  };
                `}"
              />
              <div>
                <button
                  type="button"
                  javascript="${javascript`
                    const popover = javascript.popover({ element: this, trigger: "none" });
                    this.onclick = async () => {
                      await navigator.clipboard.writeText(${`${request.state.feed.publicId}@${application.userConfiguration.hostname}`});
                      popover.showPopover();
                      await utilities.sleep(1000);
                      popover.hidePopover();
                    };
                  `}"
                >
                  <i class="bi bi-copy"></i>  Copy
                </button>
                <div type="popover">Copied</div>
              </div>
            </div>
          </div>
          <div>
            <p>Subscribe on your feed reader to the following Atom feed:</p>
            <div
              css="${css`
                display: flex;
                gap: var(--size--0-5rem);
                @media (max-width: 400px) {
                  flex-direction: column;
                }
              `}"
            >
              <input
                type="text"
                value="https://${
                  application.userConfiguration.hostname
                }/feeds/${request.state.feed.publicId}.xml"
                readonly
                css="${css`
                  flex: 1;
                `}"
                javascript="${javascript`
                  this.onclick = () => {
                    this.select();
                  };
                `}"
              />
              <div>
                <button
                  type="button"
                  javascript="${javascript`
                    const popover = javascript.popover({ element: this, trigger: "none" });
                    this.onclick = async () => {
                      await navigator.clipboard.writeText(${`https://${
                        application.userConfiguration.hostname
                      }/feeds/${request.state.feed.publicId}.xml`});
                      popover.showPopover();
                      await utilities.sleep(1000);
                      popover.hidePopover();
                    };
                  `}"
                >
                  <i class="bi bi-copy"></i>  Copy
                </button>
                <div type="popover">Copied</div>
              </div>
            </div>
          </div>
          <p><a href="/">← Create another feed</a></p>
          <hr />
          <div
            key="feeds/patch"
            type="form"
            method="PATCH"
            action="/feeds/${request.state.feed.publicId}"
            css="${css`
              display: flex;
              flex-direction: column;
              gap: var(--size--1rem);
            `}"
          >
            <div>
              <h2>Feed settings</h2>
              <label>
                <div><small>Title</small></div>
                <input
                  type="text"
                  name="title"
                  value="${request.state.feed.title}"
                  required
                  maxlength="200"
                  css="${css`
                    width: 100%;
                  `}"
                />
              </label>
            </div>
            <label>
              <div><small>Icon</small></div>
              <input
                type="text"
                name="icon"
                placeholder="https://example.com/favicon.ico"
                value="${request.state.feed.icon ?? ""}"
                maxlength="200"
                css="${css`
                  width: 100%;
                `}"
                javascript="${javascript`
                  this.onvalidate = () => {
                    try {
                      new URL(this.value);
                    }
                    catch {
                      throw new javascript.ValidationError("Invalid URL.");
                    }
                  };
                `}"
              />
            </label>
            <div><button type="submit">Update feed settings</button></div>
          </div>
          <hr />
          <div
            key="feeds/delete"
            type="form"
            method="DELETE"
            action="/feeds/${request.state.feed.publicId}"
            css="${css`
              display: flex;
              flex-direction: column;
              gap: var(--size--1rem);
            `}"
          >
            <div>
              <h2>Delete feed</h2>
              <p
                css="${css`
                  color: light-dark(
                    var(--color--red--5),
                    var(--color--red--5)
                  );
                `}"
              >
                <i class="bi bi-exclamation-triangle-fill"></i> This action
                cannot be reverted! Your feed and all its entries will be lost!
              </p>
            </div>
            <p>
              Before you proceed, we recommend that you unsubscribe from the
              publisher (typically you do that by following a link in a feed
              entry) and unsubscribe from the feed on the feed reader.
            </p>
            <label>
              <div><small>Feed title confirmation</small></div>
              <input
                type="text"
                placeholder="${request.state.feed.title}"
                required
                css="${css`
                  width: 100%;
                `}"
                javascript="${javascript`
                  this.onvalidate = () => {
                    if (this.value !== ${request.state.feed.title})
                      throw new javascript.ValidationError(${`Incorrect feed title confirmation: “${request.state.feed.title}”`});
                  };
                `}"
              />
            </label>
            <div><button type="submit">Delete feed</button></div>
          </div>
        `,
      }),
    );
  },
});

application.webServer?.push({
  method: "PATCH",
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)$"),
  handler: (
    request: serverTypes.Request<
      {},
      {},
      {},
      { title: string; icon: string },
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (request.state.feed === undefined) return;
    if (
      typeof request.body.title !== "string" ||
      request.body.title.trim() === "" ||
      request.body.title.length > 200 ||
      typeof request.body.icon !== "string" ||
      (request.body.icon.trim() !== "" &&
        (request.body.icon.length > 200 ||
          (() => {
            try {
              new URL(request.body.icon);
              return false;
            } catch {
              return true;
            }
          })()))
    )
      throw "validation";
    application.database.run(
      sql`
        update "feeds"
        set
          "title" = ${request.body.title},
          "icon" = ${request.body.icon.trim() === "" ? null : request.body.icon}
        where "id" = ${request.state.feed.id};
      `,
    );
    response.setFlash!(html`Feed settings updated successfully.`);
    response.redirect!();
  },
});

application.webServer?.push({
  method: "DELETE",
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)$"),
  handler: (
    request: serverTypes.Request<
      {},
      {},
      {},
      {},
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (request.state.feed === undefined) return;
    application.database.transaction(() => {
      application.database.run(
        sql`
          delete from "feedWebSubSubscriptions" where "feed" = ${request.state.feed!.id};
        `,
      );
      for (const feedEntry of application.database.all<{ id: number }>(
        sql`
          select "id" from "feedEntries" where "feed" = ${request.state.feed!.id};
        `,
      )) {
        application.database.run(
          sql`
            delete from "feedEntryEnclosureLinks" where "feedEntry" = ${feedEntry.id};
          `,
        );
        application.database.run(
          sql`
            delete from "feedEntries" where "id" = ${feedEntry.id};
          `,
        );
      }
      application.database.run(
        sql`
          delete from "feeds" where "id" = ${request.state.feed!.id};
        `,
      );
    });
    response.setFlash!(html`Feed deleted successfully.`);
    response.redirect!("/");
  },
});

application.webServer?.push({
  method: "GET",
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)\\.xml$"),
  handler: (
    request: serverTypes.Request<
      {},
      {},
      {},
      {},
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (request.state.feed === undefined) return;
    const feedEntries = application.database.all<{
      id: number;
      publicId: string;
      createdAt: string;
      author: string | null;
      title: string;
      content: string;
    }>(
      sql`
        select "id", "publicId", "createdAt", "author", "title", "content"
        from "feedEntries"
        where "feed" = ${request.state.feed.id}
        order by "id" desc;
      `,
    );
    response
      .setHeader("Content-Type", "application/atom+xml; charset=utf-8")
      .send(
        application.partials.feed({ feed: request.state.feed, feedEntries }),
      );
  },
});

application.webServer?.push({
  method: "GET",
  pathname: new RegExp(
    "^/feeds/(?<feedPublicId>[A-Za-z0-9]+)/entries/(?<feedEntryPublicId>[A-Za-z0-9]+)\\.html$",
  ),
  handler: (
    request: serverTypes.Request<
      { feedEntryPublicId: string },
      {},
      {},
      {},
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (
      request.state.feed === undefined ||
      typeof request.pathname.feedEntryPublicId !== "string"
    )
      return;
    const feedEntry = application.database.get<{
      content: string;
    }>(
      sql`
        select "feedEntries"."content" as "content"
        from "feedEntries"
        where
          "feedEntries"."feed" = ${request.state.feed.id} and
          "feedEntries"."publicId" = ${request.pathname.feedEntryPublicId};
      `,
    );
    if (feedEntry === undefined) return;
    response
      .setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src *; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
      )
      .setHeader("Cross-Origin-Embedder-Policy", "unsafe-none")
      .send(feedEntry.content);
  },
});

application.webServer?.push({
  method: "POST",
  pathname: new RegExp("^/feeds/(?<feedPublicId>[A-Za-z0-9]+)/websub$"),
  handler: async (
    request: serverTypes.Request<
      {},
      {},
      {},
      {
        "hub.mode": "subscribe" | "unsubscribe";
        "hub.topic": string;
        "hub.url": string;
        "hub.callback": string;
        "hub.secret": string;
      },
      Application["types"]["states"]["Feed"]
    >,
    response,
  ) => {
    if (request.state.feed === undefined) return;
    request.body["hub.topic"] ??= request.body["hub.url"];
    if (
      (request.body["hub.mode"] !== "subscribe" &&
        request.body["hub.mode"] !== "unsubscribe") ||
      request.body["hub.topic"] !==
        `https://${
          application.userConfiguration.hostname
        }/feeds/${request.state.feed.publicId}.xml` ||
      typeof request.body["hub.callback"] !== "string" ||
      (() => {
        try {
          return new URL(request.body["hub.callback"]).href;
        } catch {
          return undefined;
        }
      })() !== request.body["hub.callback"] ||
      (new URL(request.body["hub.callback"]).protocol !== "https:" &&
        new URL(request.body["hub.callback"]).protocol !== "http:") ||
      new URL(request.body["hub.callback"]).hostname ===
        application.userConfiguration.hostname ||
      new URL(request.body["hub.callback"]).hostname === "localhost" ||
      new URL(request.body["hub.callback"]).hostname === "127.0.0.1" ||
      (request.body["hub.secret"] !== undefined &&
        typeof request.body["hub.secret"] !== "string") ||
      (typeof request.body["hub.secret"] === "string" &&
        request.body["hub.secret"].length === 0) ||
      (request.body["hub.mode"] === "subscribe" &&
        application.database.get<{ count: number }>(
          sql`
            select count(*) as "count"
            from "feedWebSubSubscriptions"
            where
              "feed" = ${request.state.feed.id} and
              "callback" != ${request.body["hub.callback"]};
          `,
        )!.count > 10)
    )
      throw "validation";
    const feedWebSubSubscription = application.database.get<{ id: number }>(
      sql`
        select "id"
        from "feedWebSubSubscriptions"
        where
          "feed" = ${request.state.feed!.id} and
          "callback" = ${request.body["hub.callback"]};
      `,
    );
    if (
      request.body["hub.mode"] === "unsubscribe" &&
      feedWebSubSubscription === undefined
    )
      return;
    application.database.backgroundJob({
      type: "feedWebSubSubscriptions.verify",
      parameters: {
        feedId: request.state.feed.id,
        "hub.mode": request.body["hub.mode"],
        "hub.topic": request.body["hub.topic"],
        "hub.callback": request.body["hub.callback"],
        "hub.secret": request.body["hub.secret"],
      },
    });
    response.statusCode = 202;
    response.send();
  },
});

if (application.commandLineArguments.values.type === "backgroundJobWorker")
  for (
    let backgroundJobIndex = 0;
    backgroundJobIndex < 32;
    backgroundJobIndex++
  )
    application.database.backgroundJobWorker<{
      feedId: number;
      "hub.mode": "subscribe" | "unsubscribe";
      "hub.topic": string;
      "hub.callback": string;
      "hub.secret": string | undefined;
    }>(
      {
        type: "feedWebSubSubscriptions.verify",
        timeout: Temporal.Duration.from({ seconds: 5 }).total("milliseconds"),
        retries: 0,
      },
      async (parameters) => {
        const feed = application.database.get<{
          id: number;
        }>(
          sql`
            select "id"
            from "feeds"
            where "id" = ${parameters.feedId};
          `,
        );
        if (feed === undefined) return;
        const feedWebSubSubscription = application.database.get<{
          id: number;
        }>(
          sql`
            select "id"
            from "feedWebSubSubscriptions"
            where
              "feed" = ${feed.id} and
              "callback" = ${parameters["hub.callback"]};
          `,
        );
        if (
          parameters["hub.mode"] === "unsubscribe" &&
          feedWebSubSubscription === undefined
        )
          return;
        const verificationChallenge = cryptoRandomString({
          length: 100,
          characters: "abcdefghijklmnopqrstuvwxyz0123456789",
        });
        const verificationURL = new URL(parameters["hub.callback"]);
        verificationURL.searchParams.append("hub.mode", parameters["hub.mode"]);
        verificationURL.searchParams.append(
          "hub.topic",
          parameters["hub.topic"],
        );
        verificationURL.searchParams.append(
          "hub.challenge",
          verificationChallenge,
        );
        if (parameters["hub.mode"] === "subscribe")
          verificationURL.searchParams.append(
            "hub.lease_seconds",
            String(24 * 60 * 60),
          );
        const verificationResponse = await fetch(verificationURL, {
          redirect: "manual",
        });
        if (
          !verificationResponse.ok ||
          (await verificationResponse.text()) !== verificationChallenge
        )
          return;
        if (parameters["hub.mode"] === "subscribe") {
          if (feedWebSubSubscription === undefined)
            application.database.run(
              sql`
                insert into "feedWebSubSubscriptions" (
                  "feed",
                  "createdAt",
                  "callback",
                  "secret"
                )
                values (
                  ${feed.id},
                  ${Temporal.Now.instant().toString()},
                  ${parameters["hub.callback"]},
                  ${parameters["hub.secret"] ?? null}
                );
              `,
            );
          else
            application.database.run(
              sql`
                update "feedWebSubSubscriptions"
                set
                  "createdAt" = ${Temporal.Now.instant().toString()},
                  "secret" = ${parameters["hub.secret"] ?? null}
                where "id" = ${feedWebSubSubscription.id};
              `,
            );
        } else if (parameters["hub.mode"] === "unsubscribe")
          application.database.run(
            sql`
              delete from "feedWebSubSubscriptions" where "id" = ${feedWebSubSubscription!.id};
            `,
          );
        else throw new Error();
      },
    );

application.webServer?.push({
  handler: (request, response) => {
    response.statusCode = 404;
    response.send(
      application.layout({
        request,
        response,
        head: html`<title>Not found · Kill the Newsletter!</title>`,
        body: html`
          <div>
            <h2>Not found</h2>
            <p>
              If you expected to see the web version of a newsletter entry, you
              may be interested in the answer to the question
              <a href="/">“Why are old entries disappearing?”</a>.
            </p>
          </div>
        `,
      }),
    );
  },
});

application.webServer?.push({
  error: true,
  handler: (request, response) => {
    response.send(
      application.layout({
        request,
        response,
        head: html`<title>Server error · Kill the Newsletter!</title>`,
        body: html`
          <div>
            <h2>Server error.</h2>
            <p>
              Please report this issue to
              <a
                href="mailto:kill-the-newsletter@leafac.com?${new URLSearchParams(
                  {
                    subject: "Report issue",
                    body: "Please describe the circumstances under which you reached the issue, including any information that may be relevant, for example, browser version, operating system version, and so forth:",
                  },
                )
                  .toString()
                  .replaceAll("+", "%20")}"
                >kill-the-newsletter@leafac.com</a
              >.
            </p>
          </div>
        `,
      }),
    );
  },
});

if (application.commandLineArguments.values.type === "emailServer") {
  type SMTPServerSessionStates = {
    states: {
      feed: {
        id: number;
        publicId: string;
      };
    }[];
  };
  application.emailServer = new smtpServer.SMTPServer({
    name: application.userConfiguration.hostname,
    size: 512 * 2 ** 10,
    disabledCommands: ["AUTH"],
    key: await fs.readFile(application.userConfiguration.tls.key, "utf-8"),
    cert: await fs.readFile(
      application.userConfiguration.tls.certificate,
      "utf-8",
    ),
    onMailFrom: util.callbackify(
      async (
        address: smtpServer.SMTPServerAddress,
        session: smtpServer.SMTPServerSession & SMTPServerSessionStates,
      ) => {
        session.states = [];
        if (
          address.address.match(utilities.emailRegExp) === null ||
          ["blogtrottr.com", "feedrabbit.com"].some((hostname) =>
            address.address.endsWith("@" + hostname),
          )
        )
          throw new Error();
      },
    ),
    onRcptTo: util.callbackify(
      async (
        address: smtpServer.SMTPServerAddress,
        session: smtpServer.SMTPServerSession & SMTPServerSessionStates,
      ) => {
        if (
          address.address.match(utilities.emailRegExp) === null &&
          !(
            application.userConfiguration.environment === "development" &&
            address.address.match(/^[a-z0-9._%+-=]+@localhost$/i) !== null
          )
        )
          throw new Error();
        const [feedPublicId, hostname] = address.address.split("@");
        if (hostname !== application.userConfiguration.hostname)
          throw new Error();
        const feed = application.database.get<{
          id: number;
          publicId: string;
        }>(
          sql`
            select "id", "publicId" from "feeds" where "publicId" = ${feedPublicId};
          `,
        );
        if (feed === undefined) throw new Error();
        session.states.push({ feed });
      },
    ),
    onData: util.callbackify(
      async (
        emailStream: smtpServer.SMTPServerDataStream,
        session: smtpServer.SMTPServerSession & SMTPServerSessionStates,
      ) => {
        try {
          if (session.envelope.mailFrom === false) throw new Error();
          const email = await PostalMime.parse(
            stream.Readable.toWeb(emailStream) as ReadableStream,
          );
          if (emailStream.sizeExceeded) throw new Error();
          const emailBody =
            typeof email.html === "string"
              ? email.html
              : html`<pre>${email.text ?? ""}</pre>`;
          const emailBodyDOM = new DOMParser()
            .parseFromString(
              emailBody.trim().startsWith(`<!doctype`)
                ? emailBody
                : html`
                    <!doctype html>
                    <html>
                      <body>
                        $${emailBody}
                      </body>
                    </html>
                  `,
              "text/html",
            )
            .querySelector("html");
          const feedEntryEnclosures = new Array<{ id: number }>();
          for (const attachment of email.attachments) {
            const content = Buffer.from(attachment.content as ArrayBuffer);
            const feedEntryEnclosure = application.database.get<{
              id: number;
              publicId: string;
              name: string;
            }>(
              sql`
                select * from "feedEntryEnclosures" where "id" = ${
                  application.database.run(
                    sql`
                      insert into "feedEntryEnclosures" (
                        "publicId",
                        "type",
                        "length",
                        "name"
                      )
                      values (
                        ${cryptoRandomString({
                          length: 40,
                          characters: "abcdefghijklmnopqrstuvwxyz0123456789",
                        })},
                        ${attachment.mimeType},
                        ${content.length},
                        ${
                          attachment.filename?.replaceAll(
                            /[^A-Za-z0-9_.-]/g,
                            "-",
                          ) ?? "untitled"
                        }
                      );
                    `,
                  ).lastInsertRowid
                };
              `,
            )!;
            await fs.mkdir(
              path.join(
                application.userConfiguration.dataDirectory,
                "files",
                feedEntryEnclosure.publicId,
              ),
              { recursive: true },
            );
            await fs.writeFile(
              path.join(
                application.userConfiguration.dataDirectory,
                "files",
                feedEntryEnclosure.publicId,
                feedEntryEnclosure.name,
              ),
              content,
            );
            feedEntryEnclosures.push(feedEntryEnclosure);
            if (typeof attachment.contentId === "string")
              for (const element of emailBodyDOM.querySelectorAll(
                'img[src^="cid:"]',
              ))
                if (
                  attachment.contentId.replaceAll(/^<|>$/g, "") ===
                  element
                    .getAttribute("src")!
                    .replace(/^cid:/, "")
                    .replaceAll(/^<|>$/g, "")
                )
                  element.setAttribute(
                    "src",
                    `/files/${feedEntryEnclosure.publicId}/${feedEntryEnclosure.name}`,
                  );
          }
          for (const state of session.states)
            application.database.transaction(() => {
              application.database.run(
                sql`
                  update "feeds"
                  set "emailIcon" = ${`https://${(session.envelope.mailFrom as smtpServer.SMTPServerAddress).address.split("@")[1]}/favicon.ico`}
                  where "id" = ${state.feed.id};
                `,
              );
              const feedEntry = application.database.get<{
                id: number;
                publicId: string;
              }>(
                sql`
                  select * from "feedEntries" where "id" = ${
                    application.database.run(
                      sql`
                        insert into "feedEntries" (
                          "publicId",
                          "feed",
                          "createdAt",
                          "author",
                          "title",
                          "content"
                        )
                        values (
                          ${cryptoRandomString({
                            length: 40,
                            characters: "abcdefghijklmnopqrstuvwxyz0123456789",
                          })},
                          ${state.feed.id},
                          ${Temporal.Now.instant().toString()},
                          ${(session.envelope.mailFrom as smtpServer.SMTPServerAddress).address},
                          ${email.subject ?? "Untitled"},
                          ${html`
                            <!doctype html>
                            $${emailBodyDOM.outerHTML}
                          `}
                        );
                      `,
                    ).lastInsertRowid
                  };
                `,
              )!;
              for (const feedEntryEnclosure of feedEntryEnclosures)
                application.database.run(
                  sql`
                    insert into "feedEntryEnclosureLinks" (
                      "feedEntry",
                      "feedEntryEnclosure"
                    ) values (
                      ${feedEntry.id},
                      ${feedEntryEnclosure.id}
                    );
                  `,
                );
              const deletedFeedEntries = application.database.all<{
                id: number;
                publicId: string;
                title: string;
                content: string;
              }>(
                sql`
                  select "id", "publicId", "title", "content"
                  from "feedEntries"
                  where "feed" = ${state.feed.id}
                  order by "id" asc;
                `,
              );
              let feedLength = 0;
              while (0 < deletedFeedEntries.length) {
                const feedEntry = deletedFeedEntries.pop()!;
                feedLength += feedEntry.title.length + feedEntry.content.length;
                if (512 * 2 ** 10 < feedLength) break;
              }
              for (const deletedFeedEntry of deletedFeedEntries) {
                application.database.run(
                  sql`
                    delete from "feedEntryEnclosureLinks" where "feedEntry" = ${deletedFeedEntry.id};
                  `,
                );
                application.database.run(
                  sql`
                    delete from "feedEntries" where "id" = ${deletedFeedEntry.id};
                  `,
                );
              }
              for (const feedWebSubSubscription of application.database.all<{
                id: number;
              }>(
                sql`
                  select "id" from "feedWebSubSubscriptions" where "feed" = ${state.feed.id};
                `,
              ))
                application.database.backgroundJob({
                  type: "feedWebSubSubscriptions.dispatch",
                  parameters: {
                    feedId: state.feed.id,
                    feedEntryId: feedEntry.id,
                    feedWebSubSubscriptionId: feedWebSubSubscription.id,
                  },
                });
              utilities.log(
                "EMAIL",
                "SUCCESS",
                "FEED",
                String(state.feed.publicId),
                "ENTRY",
                feedEntry.publicId,
                (session.envelope.mailFrom as smtpServer.SMTPServerAddress)
                  .address,
                "DELETED ENTRIES",
                JSON.stringify(
                  deletedFeedEntries.map(
                    (deletedFeedEntry) => deletedFeedEntry.publicId,
                  ),
                ),
              );
            });
        } finally {
          emailStream.resume();
        }
      },
    ),
  });
  application.emailServer.listen(25);
  process.once("gracefulTermination", () => {
    application.emailServer!.close();
  });
  for (const file of [
    application.userConfiguration.tls.key,
    application.userConfiguration.tls.certificate,
  ])
    fsCallback
      .watchFile(file, () => {
        node.exit();
      })
      .unref();
}

if (application.commandLineArguments.values.type === "backgroundJobWorker") {
  for (let backgroundJobIndex = 0; backgroundJobIndex < 8; backgroundJobIndex++)
    application.database.backgroundJobWorker<{
      feedId: number;
      feedEntryId: number;
      feedWebSubSubscriptionId: number;
    }>(
      {
        type: "feedWebSubSubscriptions.dispatch",
        timeout: Temporal.Duration.from({ seconds: 5 }).total("milliseconds"),
        retries: 0,
      },
      async (parameters) => {
        const feed = application.database.get<{
          publicId: string;
          title: string;
          icon: string | null;
          emailIcon: string | null;
        }>(
          sql`
            select "publicId", "title", "icon", "emailIcon"
            from "feeds"
            where "id" = ${parameters.feedId};
          `,
        );
        if (feed === undefined) return;
        const feedEntry = application.database.get<{
          id: number;
          publicId: string;
          createdAt: string;
          author: string | null;
          title: string;
          content: string;
        }>(
          sql`
            select "id", "publicId", "createdAt", "author", "title", "content"
            from "feedEntries"
            where "id" = ${parameters.feedEntryId};
          `,
        );
        if (feedEntry === undefined) return;
        const feedWebSubSubscription = application.database.get<{
          id: number;
          callback: string;
          secret: string | null;
        }>(
          sql`
            select "id", "callback", "secret"
            from "feedWebSubSubscriptions"
            where "id" = ${parameters.feedWebSubSubscriptionId};
          `,
        );
        if (feedWebSubSubscription === undefined) return;
        const body = application.partials.feed({
          feed,
          feedEntries: [feedEntry],
        });
        const response = await fetch(feedWebSubSubscription.callback, {
          redirect: "manual",
          method: "POST",
          headers: {
            "Content-Type": "application/atom+xml; charset=utf-8",
            Link: `<https://${
              application.userConfiguration.hostname
            }/feeds/${feed.publicId}.xml>; rel="self", <https://${
              application.userConfiguration.hostname
            }/feeds/${feed.publicId}/websub>; rel="hub"`,
            ...(typeof feedWebSubSubscription.secret === "string"
              ? {
                  "X-Hub-Signature": `sha256=${crypto.createHmac("sha256", feedWebSubSubscription.secret).update(body).digest("hex")}`,
                }
              : {}),
          },
          body,
        });
        if (response.status === 410)
          application.database.run(
            sql`
              delete from "feedWebSubSubscriptions" where "id" = ${feedWebSubSubscription.id};
            `,
          );
        else if (String(response.status).startsWith("4"))
          utilities.log(
            "feedWebSubSubscriptions.dispatch",
            "REQUEST ERROR",
            String(response),
          );
        else if (!response.ok) throw new Error(`Response: ${String(response)}`);
      },
    );

  node.setInterval(
    { duration: Temporal.Duration.from({ hours: 1 }).total("milliseconds") },
    async () => {
      for (const feedEntry of application.database.all<{
        id: number;
      }>(
        sql`
          select "id"
          from "feedEntries"
          where "createdAt" < ${Temporal.Now.zonedDateTimeISO().subtract({ days: 30 }).toInstant().toString()};
        `,
      )) {
        application.database.run(
          sql`
            delete from "feedEntryEnclosureLinks" where "feedEntry" = ${feedEntry.id};
          `,
        );
        application.database.run(
          sql`
            delete from "feedEntries" where "id" = ${feedEntry.id};
          `,
        );
      }

      for (const feedEntryEnclosure of application.database.all<{
        id: number;
        publicId: string;
      }>(
        sql`
          select
            "feedEntryEnclosures"."id" as "id",
            "feedEntryEnclosures"."publicId" as "publicId"
          from "feedEntryEnclosures"
          left join "feedEntryEnclosureLinks" on "feedEntryEnclosures"."id" = "feedEntryEnclosureLinks"."feedEntryEnclosure"
          where "feedEntryEnclosureLinks"."id" is null;
        `,
      )) {
        await fs.rm(
          path.join(
            application.userConfiguration.dataDirectory,
            "files",
            feedEntryEnclosure.publicId,
          ),
          { recursive: true, force: true },
        );
        application.database.run(
          sql`
            delete from "feedEntryEnclosures" where "id" = ${feedEntryEnclosure.id};
          `,
        );
      }

      application.database.run(
        sql`
          delete from "feedWebSubSubscriptions" where "createdAt" < ${Temporal.Now.zonedDateTimeISO().subtract({ days: 1 }).toInstant().toString()};
        `,
      );
    },
  );
}

if (application.commandLineArguments.values.type === "initialize") {
  await application.database.migrate(
    sql`
      CREATE TABLE "feeds" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "reference" TEXT NOT NULL UNIQUE,
        "title" TEXT NOT NULL
      ) STRICT;
      CREATE INDEX "feedsReference" ON "feeds" ("reference");
      CREATE TABLE "entries" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT,
        "reference" TEXT NOT NULL UNIQUE,
        "createdAt" TEXT NOT NULL,
        "feed" INTEGER NOT NULL REFERENCES "feeds" ON DELETE CASCADE,
        "title" TEXT NOT NULL,
        "content" TEXT NOT NULL
      ) STRICT;
      CREATE INDEX "entriesReference" ON "entries" ("reference");
      CREATE INDEX "entriesFeed" ON "entries" ("feed");
    `,

    (database) => {
      database.execute(
        sql`
          alter table "feeds" rename to "old_feeds";
          alter table "entries" rename to "old_entries";

          create table "feeds" (
            "id" integer primary key autoincrement,
            "externalId" text not null unique,
            "title" text not null
          ) strict;
          create index "feeds_externalId" on "feeds" ("externalId");
          create table "feedEntries" (
            "id" integer primary key autoincrement,
            "externalId" text not null unique,
            "feed" integer not null references "feeds",
            "createdAt" text not null,
            "title" text not null,
            "content" text not null
          ) strict;
          create index "feedEntries_externalId" on "feedEntries" ("externalId");
          create index "feedEntries_feed" on "feedEntries" ("feed");

          insert into "feeds" ("id", "externalId", "title")
          select "id", "reference", "title" from "old_feeds" order by "id" asc;
          insert into "feedEntries" ("id", "externalId", "feed", "createdAt", "title", "content")
          select "id", "reference", "feed", "createdAt", "title", "content" from "old_entries" order by "id" asc;

          drop table "old_feeds";
          drop table "old_entries";
        `,
      );

      if (application.userConfiguration.environment === "development") {
        const feed = database.get<{ id: number }>(
          sql`
            select * from "feeds" where "id" = ${
              database.run(
                sql`
                  insert into "feeds" ("externalId", "title")
                  values (${"r5bsqg3w6gqrsv7m59f1"}, ${"Example of a feed"});
                `,
              ).lastInsertRowid
            };
          `,
        )!;
        database.run(
          sql`
            insert into "feedEntries" ("externalId", "feed", "createdAt", "title", "content")
            values (
              ${"fjdkqejwpk22"},
              ${feed.id},
              ${Temporal.Now.instant().toString()},
              ${"Example of a feed entry"},
              ${html`<p>Hello <strong>World</strong> <img src="https://interactive-examples.mdn.mozilla.net/media/cc0-images/grapefruit-slice-332-332.jpg" /></p>`}
            );
          `,
        );
        database.run(
          sql`
            insert into "feedEntries" ("externalId", "feed", "createdAt", "title", "content")
            values (
              ${"fjrl1k4j234"},
              ${feed.id},
              ${Temporal.Now.instant().toString()},
              ${"Another example of a feed entry"},
              ${html`<p>Hello <strong>World</strong></p>`}
            );
          `,
        );
      }
    },

    sql`
      create table "feedVisualizations" (
        "id" integer primary key autoincrement,
        "feed" integer not null references "feeds",
        "createdAt" text not null
      ) strict;
      create index "feedVisualizations_feed" on "feedVisualizations" ("feed");
      create index "feedVisualizations_createdAt" on "feedVisualizations" ("createdAt");
    `,

    sql`
      create table "feedWebSubSubscriptions" (
        "id" integer primary key autoincrement,
        "feed" integer not null references "feeds",
        "createdAt" text not null,
        "callback" text not null,
        "secret" text null,
        unique ("feed", "callback")
      ) strict;
      create index "feedWebSubSubscriptions_feed" on "feedWebSubSubscriptions" ("feed");
      create index "feedWebSubSubscriptions_createdAt" on "feedWebSubSubscriptions" ("createdAt");
      create index "feedWebSubSubscriptions_callback" on "feedWebSubSubscriptions" ("callback");
    `,

    sql`
      create table "feedEntryEnclosures" (
        "id" integer primary key autoincrement,
        "externalId" text not null unique,
        "type" text not null,
        "length" integer not null,
        "name" text not null
      ) strict;

      create table "feedEntryEnclosureLinks" (
        "id" integer primary key autoincrement,
        "feedEntry" integer not null references "feedEntries",
        "feedEntryEnclosure" integer not null references "feedEntryEnclosures"
      ) strict;
      create index "feedEntryEnclosureLinks_feedEntry" on "feedEntryEnclosureLinks" ("feedEntry");
      create index "feedEntryEnclosureLinks_feedEntryEnclosure" on "feedEntryEnclosureLinks" ("feedEntryEnclosure");
    `,

    sql`
      alter table "feeds" add column "icon" text null;
      alter table "feedEntries" add column "author" text null;
    `,

    sql`
      alter table "feeds" rename column "icon" to "emailIcon";
      alter table "feeds" add column "icon" text null;
    `,

    sql`
      alter table "feeds" rename column "externalId" to "publicId";
      alter table "feedEntries" rename column "externalId" to "publicId";
      alter table "feedEntryEnclosures" rename column "externalId" to "publicId";

      drop index "feeds_externalId";
      drop index "feedEntries_externalId";
      drop index "feedEntries_feed";
      drop index "feedVisualizations_feed";
      drop index "feedVisualizations_createdAt";
      drop index "feedWebSubSubscriptions_feed";
      drop index "feedWebSubSubscriptions_createdAt";
      drop index "feedWebSubSubscriptions_callback";
      drop index "feedEntryEnclosureLinks_feedEntry";
      drop index "feedEntryEnclosureLinks_feedEntryEnclosure";

      create index "index_feeds_publicId" on "feeds" ("publicId");
      create index "index_feedEntries_publicId" on "feedEntries" ("publicId");
      create index "index_feedEntries_feed" on "feedEntries" ("feed");
      create index "index_feedVisualizations_feed" on "feedVisualizations" ("feed");
      create index "index_feedVisualizations_createdAt" on "feedVisualizations" ("createdAt");
      create index "index_feedWebSubSubscriptions_feed" on "feedWebSubSubscriptions" ("feed");
      create index "index_feedWebSubSubscriptions_createdAt" on "feedWebSubSubscriptions" ("createdAt");
      create index "index_feedWebSubSubscriptions_callback" on "feedWebSubSubscriptions" ("callback");
      create index "index_feedEntryEnclosureLinks_feedEntry" on "feedEntryEnclosureLinks" ("feedEntry");
      create index "index_feedEntryEnclosureLinks_feedEntryEnclosure" on "feedEntryEnclosureLinks" ("feedEntryEnclosure");
    `,

    sql`
      drop table "feedVisualizations";
      create index "index_feedEntries_createdAt" on "feedEntries" ("createdAt");
    `,
  );

  fsCallback.writeSync(3, JSON.stringify(application));
}

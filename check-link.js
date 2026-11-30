const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { Remarkable } = require("remarkable");

const md = new Remarkable({ html: true });

const EN_MENU_PATH = path.join(__dirname, "site/en/menuStructure/en.json");
const EN_MDS_PATH = path.join(__dirname, "site/en/");
const EN_FRAGMENTS_PATH = path.join(__dirname, "site/en/fragments/");
const EN_VARS_PATH = path.join(__dirname, "site/en/Variables.json");

const getMenuJson = (filePath) => {
	const doc = fs.readFileSync(filePath);
	return JSON.parse(doc.toString());
};

const getMenuIds = (data) => {
	if (data?.menuList?.length) {
		return data.menuList.map((v) => v.id);
	}

	return data.reduce((acc, cur) => {
		const { children = [] } = cur;
		if (children.length) {
			return acc.concat(getMenuIds(children));
		}
		return acc.concat(cur.id);
	}, []);
};

// check if id is duplicate in menustructor
const checkSameId = (ids, prefix = "", errors = []) => {
	const arr = [];
	const sameArr = new Set();
	ids.forEach((v) => {
		arr.includes(v) ? sameArr.add(v) : arr.push(v);
	});
	if (sameArr.size > 0) {
		let warning = "";
		sameArr.forEach(
			(v) =>
				(warning += `Menustructure ${prefix}.json - id: ${
					v || `''`
				} is duplicate. \n`)
		);
		errors.push(warning);
	}
	return "";
};

const metaRegx = /(\S+)\s*?:\s*([\s\S]*?)(?=$|\n)/g;
/**
 *
 * @param {*} dirPath
 * @param {*} validMds
 * @param {*} validPaths
 * @returns {
 * validMds: all valid markdown id
 * validPaths: all valid markdown file path
 * }
 */
const generateValidIds = (
	dirPath,
	validMds = [],
	validPaths = [],
	errors = []
) => {
	let filesList = fs.readdirSync(dirPath);
	for (let i = 0; i < filesList.length; i++) {
		//拼接当前文件的路径(上一层路径+当前file的名字)
		let filePath = path.join(dirPath, filesList[i]);
		//根据文件路径获取文件信息，返回一个fs.Stats对象
		let stats = fs.statSync(filePath);
		if (stats.isDirectory()) {
			//递归调用
			generateValidIds(filePath, validMds, validPaths, errors);
		} else {
			if (filesList[i].includes(".md") && !dirPath.includes("fragments")) {
				const doc = fs.readFileSync(filePath);
				const content = doc.toString();
				const match = content.match(metaRegx);
				if (match && match[0].includes("id")) {
					const metaId = match[0].split(":")[1].trim();
					if (metaId !== filesList[i]) {
						errors.push(`Filename: ${filesList[i]} need same with its id`);
					}
					validMds.push(metaId);
					validPaths.push(filePath);
				}
			}
		}
	}
	return { validMds, validPaths };
};

const checkIsIdValid = (arr, validArr, errors = []) => {
	arr.forEach((v) => {
		if (!validArr.includes(v)) {
			errors.push(
				`Id: ${v} in menustructor will be a broken link, because cant find markdown file by this id. `
			);
		}
	});
};

const getCheckLinks = (content) => {
	const html = md.render(content);
	const regex = /<a\s+(?:[^>]*?\s+)?href=(["'])(.*?)\1/g;

	const checkedUrls = new Set();
	let match;
	while ((match = regex.exec(html)) !== null) {
		let link = match[2].trim();

		if (checkedUrls.has(link)) {
			continue;
		}

		checkedUrls.add(link);
	}

	const checkLinks = Array.from(checkedUrls);

	return checkLinks
		? checkLinks.filter(
				(v) =>
					v && v.includes(".md") && !v.includes("http") && !v.includes("\n")
		  )
		: [];
};

const checkInnerLink = (paths, validMds, errors = []) => {
	paths.forEach((v) => {
		const doc = fs.readFileSync(v);
		const content = doc.toString();
		const innerLinks = getCheckLinks(content);

		innerLinks.forEach((link) => {
			let ignoreAnchorLink = link.split("#")[0];
			// ignore api reference
			// api reference links with () will beacome .md after match
			if (
				link.includes("/api-reference/") ||
				link === ".md" ||
				link.indexOf("**") !== -1
			) {
				return;
			}
			if (!validMds.includes(ignoreAnchorLink)) {
				errors.push(`Check Link ${link} in ${v}`);
			}
		});
	});
};

const loadVars = (varsPath = EN_VARS_PATH) => {
	try {
		return JSON.parse(fs.readFileSync(varsPath, "utf8"));
	} catch {
		return {};
	}
};

const preprocessMarkdown = (
	content,
	{ fragmentsDir = EN_FRAGMENTS_PATH, vars = {} } = {}
) => {
	let out = content.replace(/<!--[\s\S]*?-->/g, "");
	if (fragmentsDir) {
		out = out.replace(/\{\{fragments\/([^}]+)\}\}/g, (match, name) => {
			const fp = path.join(fragmentsDir, name.trim());
			return fs.existsSync(fp) ? fs.readFileSync(fp, "utf8") : match;
		});
	}
	if (vars && Object.keys(vars).length > 0) {
		out = out.replace(/\{\{var\.([a-zA-Z0-9_]+)\}\}/g, (match, key) =>
			Object.prototype.hasOwnProperty.call(vars, key)
				? String(vars[key])
				: match
		);
	}
	return out;
};

/**
 * Produce candidate lowercase heading slugs matching GitHub / milvus.io anchor rules.
 * @param {string} rawText
 * @returns {string[]}
 */
const slugifyHeading = (rawText) => {
	const text = String(rawText || "").trim();
	if (!text) return [];
	const variants = new Set();

	// Preserve individual spaces after stripping punctuation (e.g. "Foo | Bar 3.0.x" -> "foo--bar-30x")
	const preserveSpaces = text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s\-_]/gu, "")
		.trim()
		.replace(/ /g, "-");
	if (preserveSpaces) variants.add(preserveSpaces);

	// Collapse whitespace runs to a single hyphen
	const collapsed = text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s\-_]/gu, "")
		.trim()
		.replace(/\s+/g, "-");
	if (collapsed) {
		variants.add(collapsed);
		variants.add(collapsed.replace(/-+/g, "-"));
		variants.add(collapsed.replace(/_/g, "-"));
		variants.add(collapsed.replace(/_/g, ""));
	}

	// Replace non-alphanumeric runs with a single hyphen
	const asciiHyphen = text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	if (asciiHyphen) variants.add(asciiHyphen);

	return Array.from(variants);
};

/**
 * Extract all valid lowercase anchor targets from a Markdown document:
 * headings (with duplicate suffixing), explicit {#id}, HTML id/name attributes,
 * and <div class="filter"> tab anchors.
 * @param {string} content
 * @param {{ fragmentsDir?: string, vars?: Record<string, any> }} [opts]
 * @returns {Set<string>}
 */
const extractAnchors = (content, opts = {}) => {
	const html = md.render(preprocessMarkdown(content, opts));
	const anchors = new Set();
	let match;

	// Explicit HTML id="..." or name="..."
	const idRx = /\b(?:id|name)=["']([^"']+)["']/gi;
	while ((match = idRx.exec(html)) !== null) {
		const val = match[1].trim().toLowerCase();
		if (val) anchors.add(val);
	}

	// <div class="filter"> tab anchors (e.g. <a href="#standalone">...)
	const filterRx =
		/<div\s+class=["']filter(?:\s+[^"']*)?["'][^>]*>([\s\S]*?)<\/div>/gi;
	while ((match = filterRx.exec(html)) !== null) {
		const aRx = /href=["']#([^"']+)["']/gi;
		let am;
		while ((am = aRx.exec(match[1])) !== null) {
			const val = am[1].trim().toLowerCase();
			if (val) anchors.add(val);
		}
	}

	// Markdown headings rendered as <h1>..<h6>
	const hRx = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi;
	const counts = new Map();
	while ((match = hRx.exec(html)) !== null) {
		let raw = match[1]
			.replace(/<[^>]+>/g, "")
			.replace(/&amp;/g, "&")
			.replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">")
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'");
		raw = raw.replace(/\{#([^}]+)\}\s*$/, (_, explicit) => {
			const val = explicit.trim().toLowerCase();
			if (val) anchors.add(val);
			return "";
		});
		const variants = slugifyHeading(raw);
		const primary = variants[0] || "";
		const idx = counts.get(primary) || 0;
		for (const v of variants) {
			anchors.add(v);
			if (idx > 0) anchors.add(`${v}-${idx}`);
		}
		if (primary) counts.set(primary, idx + 1);
	}

	return anchors;
};

/**
 * Extract internal links containing a #fragment, excluding <div class="multipleCode">
 * and <div class="filter"> tab switcher links.
 * @param {string} content
 * @param {{ fragmentsDir?: string, vars?: Record<string, any> }} [opts]
 * @returns {string[]}
 */
const getAnchorLinks = (content, opts = {}) => {
	let html = md.render(preprocessMarkdown(content, opts));
	html = html.replace(
		/<div\s+class=["'](?:multipleCode|filter)(?:\s+[^"']*)?["'][^>]*>[\s\S]*?<\/div>/gi,
		""
	);
	const rx = /<a\s+(?:[^>]*?\s+)?href=(["'])(.*?)\1/g;
	const seen = new Set();
	const links = [];
	let match;
	while ((match = rx.exec(html)) !== null) {
		const link = match[2].trim();
		if (!link || seen.has(link)) continue;
		seen.add(link);
		if (
			link.includes("http") ||
			link.includes("mailto:") ||
			link.includes("\n") ||
			!link.includes("#") ||
			link.includes("/api-reference/") ||
			link.includes("**")
		) {
			continue;
		}
		links.push(link);
	}
	return links;
};

const normalizeFragment = (rawFrag) => {
	try {
		return decodeURIComponent(rawFrag).trim().toLowerCase();
	} catch {
		return rawFrag.trim().toLowerCase();
	}
};

/**
 * Find broken #anchor links (both same-page #frag and cross-page target.md#frag)
 * in a single markdown page.
 * @param {string} pageId
 * @param {string} content
 * @param {Map<string, Set<string>>} anchorMap
 * @param {{ fragmentsDir?: string, vars?: Record<string, any> }} [opts]
 * @returns {Array<{ link: string, targetId: string, fragment: string, reason: string }>}
 */
const findBrokenAnchors = (pageId, content, anchorMap, opts = {}) => {
	const broken = [];
	const links = getAnchorLinks(content, opts);
	for (const link of links) {
		const hashIdx = link.indexOf("#");
		const filePart = link.slice(0, hashIdx);
		const rawFrag = link.slice(hashIdx + 1);
		if (!rawFrag) continue;

		const frag = normalizeFragment(rawFrag);
		const targetId = filePart === "" ? pageId : filePart;
		if (filePart !== "" && !filePart.endsWith(".md")) {
			continue;
		}

		if (frag.startsWith("share-")) {
			broken.push({
				link,
				targetId,
				fragment: rawFrag,
				reason: "leaked Feishu #share- anchor",
			});
			continue;
		}

		const targetAnchors = anchorMap.get(targetId);
		if (!targetAnchors) {
			// Missing target file is already reported by checkInnerLink.
			continue;
		}
		if (!targetAnchors.has(frag)) {
			broken.push({
				link,
				targetId,
				fragment: rawFrag,
				reason: `anchor #${rawFrag} not found in ${targetId}`,
			});
		}
	}
	return broken;
};

/**
 * Partition current broken anchors into newly introduced errors vs pre-existing warnings.
 * @param {Array<{ link: string, targetId: string, fragment: string, reason: string }>} currentBroken
 * @param {Array<{ link: string }>} baseBroken
 */
const diffBrokenAnchors = (currentBroken, baseBroken) => {
	const baseSet = new Set(baseBroken.map((item) => item.link));
	const added = [];
	const preExisting = [];
	for (const item of currentBroken) {
		if (baseSet.has(item.link)) {
			preExisting.push(item);
		} else {
			added.push(item);
		}
	}
	return { added, preExisting };
};

const runGit = (args) => {
	try {
		return execFileSync("git", args, {
			cwd: __dirname,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		return "";
	}
};

const gitShow = (rev, relPath) => {
	try {
		return execFileSync("git", ["show", `${rev}:${relPath}`], {
			cwd: __dirname,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		return null;
	}
};

const getChangedMdPaths = (diffRev) => {
	const changed = new Set();
	for (const line of runGit(["status", "--porcelain"]).split("\n")) {
		if (line.length < 4) continue;
		const rel = line.slice(3).trim().replace(/^"|"$/g, "");
		if (rel.startsWith("site/en/") && rel.endsWith(".md")) {
			changed.add(path.resolve(__dirname, rel));
		}
	}
	if (diffRev) {
		for (const line of runGit([
			"diff",
			"--name-only",
			`${diffRev}...HEAD`,
		]).split("\n")) {
			const rel = line.trim().replace(/^"|"$/g, "");
			if (rel.startsWith("site/en/") && rel.endsWith(".md")) {
				changed.add(path.resolve(__dirname, rel));
			}
		}
	}
	return changed;
};

const checkAnchors = (
	validPaths,
	validMds,
	{ diffRev = null, checkAll = false, errors = [], warnings = [] } = {}
) => {
	if (!diffRev && !checkAll) return;

	const vars = loadVars();
	const opts = { fragmentsDir: EN_FRAGMENTS_PATH, vars };
	const idToPath = new Map();
	const pathToId = new Map();
	const anchorMap = new Map();

	for (let i = 0; i < validPaths.length; i++) {
		const id = validMds[i];
		const filePath = validPaths[i];
		idToPath.set(id, filePath);
		pathToId.set(filePath, id);
		const content = fs.readFileSync(filePath, "utf8");
		anchorMap.set(id, extractAnchors(content, opts));
	}

	if (checkAll) {
		for (const [id, filePath] of idToPath) {
			const content = fs.readFileSync(filePath, "utf8");
			for (const b of findBrokenAnchors(id, content, anchorMap, opts)) {
				errors.push(`Check Anchor ${b.link} in ${filePath} (${b.reason})`);
			}
		}
		return;
	}

	// Diff mode: fail on newly introduced broken anchors on changed files,
	// or inbound links broken by a removed/renamed heading in a changed file.
	const changedPaths = getChangedMdPaths(diffRev);
	if (changedPaths.size === 0) return;

	const baseAnchorCache = new Map();
	const getBaseAnchors = (targetId) => {
		if (baseAnchorCache.has(targetId)) return baseAnchorCache.get(targetId);
		const targetPath = idToPath.get(targetId);
		if (!targetPath) {
			baseAnchorCache.set(targetId, null);
			return null;
		}
		const rel = path.relative(__dirname, targetPath).split(path.sep).join("/");
		const baseContent = gitShow(diffRev, rel);
		const anchors =
			baseContent === null ? null : extractAnchors(baseContent, opts);
		baseAnchorCache.set(targetId, anchors);
		return anchors;
	};

	// 1. Check outbound & same-page anchors in changed pages
	const removedAnchorsByTarget = new Map();
	for (const filePath of changedPaths) {
		const id = pathToId.get(filePath);
		if (!id) continue;
		const rel = path.relative(__dirname, filePath).split(path.sep).join("/");
		const content = fs.readFileSync(filePath, "utf8");
		const curBroken = findBrokenAnchors(id, content, anchorMap, opts);

		const baseContent = gitShow(diffRev, rel);
		if (baseContent === null) {
			for (const b of curBroken) {
				errors.push(`Check Anchor ${b.link} in ${filePath} (${b.reason})`);
			}
		} else {
			if (curBroken.length > 0) {
				const baseMap = new Map(anchorMap);
				baseMap.set(id, extractAnchors(baseContent, opts));
				for (const b of curBroken) {
					const ba = getBaseAnchors(b.targetId);
					if (ba) baseMap.set(b.targetId, ba);
				}
				const baseBroken = findBrokenAnchors(id, baseContent, baseMap, opts);
				const { added, preExisting } = diffBrokenAnchors(curBroken, baseBroken);
				for (const b of added) {
					errors.push(`Check Anchor ${b.link} in ${filePath} (${b.reason})`);
				}
				for (const b of preExisting) {
					warnings.push(
						`PRE-EXISTING broken anchor (also at ${diffRev}): ${b.link} in ${filePath}`
					);
				}
			}

			// Record any anchors removed from this changed page for inbound checks
			const baseAnchors = getBaseAnchors(id);
			const curAnchors = anchorMap.get(id);
			if (baseAnchors && curAnchors) {
				const removed = new Set();
				for (const a of baseAnchors) {
					if (!curAnchors.has(a)) removed.add(a);
				}
				if (removed.size > 0) {
					removedAnchorsByTarget.set(id, removed);
				}
			}
		}
	}

	// 2. Check inbound links to any heading removed/renamed in a changed page
	if (removedAnchorsByTarget.size > 0) {
		for (const [callerId, callerPath] of idToPath) {
			if (changedPaths.has(callerPath)) continue;
			const callerContent = fs.readFileSync(callerPath, "utf8");
			for (const link of getAnchorLinks(callerContent, opts)) {
				const hashIdx = link.indexOf("#");
				const filePart = link.slice(0, hashIdx);
				const rawFrag = link.slice(hashIdx + 1);
				if (!filePart || !rawFrag) continue;
				const removed = removedAnchorsByTarget.get(filePart);
				if (!removed) continue;
				const frag = normalizeFragment(rawFrag);
				if (removed.has(frag) && !anchorMap.get(filePart).has(frag)) {
					errors.push(
						`Check Anchor ${link} in ${callerPath} (target heading #${rawFrag} removed or renamed in ${filePart})`
					);
				}
			}
		}
	}
};

const parseCliArgs = (argv) => {
	let diffRev = null;
	let checkAll = false;
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--diff" && i + 1 < argv.length) {
			diffRev = argv[++i];
		} else if (argv[i] === "--check-anchors") {
			checkAll = true;
		}
	}
	return { diffRev, checkAll };
};

const main = (argv = process.argv.slice(2)) => {
	const { diffRev, checkAll } = parseCliArgs(argv);
	const errors = [];
	const warnings = [];

	// there are two version of menu structure now
	const EN_MENU_CONTENT = getMenuJson(EN_MENU_PATH);
	const enIds = getMenuIds(EN_MENU_CONTENT);

	checkSameId(enIds, "EN", errors);

	const { validMds: enValidMds, validPaths: enValidPaths } = generateValidIds(
		EN_MDS_PATH,
		[],
		[],
		errors
	);

	const enMenuMdIds = enIds.filter((v) => v.includes(".md"));

	// check menu id valid
	checkIsIdValid(enMenuMdIds, enValidMds, errors);

	// check markdown file inner link
	checkInnerLink(enValidPaths, enValidMds, errors);

	// check markdown #anchor fragments when --diff <rev> or --check-anchors is passed
	checkAnchors(enValidPaths, enValidMds, {
		diffRev,
		checkAll,
		errors,
		warnings,
	});

	warnings.forEach((w) => console.warn(`check-link.js: warning: ${w}`));

	if (errors.length) {
		errors.forEach((v) => console.log(v));
		throw new Error("Fail");
	}
};

if (require.main === module) {
	main();
}

module.exports = {
	slugifyHeading,
	extractAnchors,
	getAnchorLinks,
	findBrokenAnchors,
	diffBrokenAnchors,
	parseCliArgs,
	main,
};

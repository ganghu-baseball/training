# 把每一課的範例、起始碼、解答都真的跑一遍。由 tools/verify.mjs 呼叫。
a <- commandArgs(FALSE); root <- normalizePath(file.path(dirname(sub("^--file=", "", grep("^--file=", a, value = TRUE))), ".."))
args <- commandArgs(TRUE); show <- args[2] == "show"; shots <- if (length(args) > 2) args[3] else ""
invisible(Sys.setlocale("LC_ALL", "C.UTF-8"))
L <- jsonlite::fromJSON(args[1], simplifyVector = FALSE)
source(file.path(root, "js", "helpers.R"), encoding = "UTF-8"); .learn$prepare(); setwd(file.path(root, "data")); bad <- 0
fam <- "Noto Sans TC"
systemfonts::register_font(fam, plain = file.path(root, "fonts/NotoSansTC.ttf"), bold = file.path(root, "fonts/NotoSansTC-Bold.ttf"))
setHook(packageEvent("ggplot2", "attach"), function(...) { ggplot2::theme_set(ggplot2::theme_gray(base_family = fam)); for (g in c("text", "label")) ggplot2::update_geom_defaults(g, list(family = fam)) })
brief <- function(r) paste(c(vapply(r$parts, function(p) if (p$k == "table") { x <- gsub("</tr>", "\n", p$html); x <- gsub("<small>", " <", x); x <- gsub("</small>", ">", x); x <- gsub("</t[hd]>", " | ", x); x <- gsub("</?[a-z][^>]*>", "", x); paste0("[表] ", p$note, "\n", trimws(x)) } else if (p$k == "note") paste("[訊息]", p$text) else p$text, ""), if (!is.null(r$error)) sprintf("[錯誤] %s | %s", r$error$text, r$error$zh)), collapse = "\n")
canvas <- function(tag) { f <- if (nzchar(shots)) file.path(shots, paste0(tag, "-%d.png")) else tempfile(fileext = ".png"); ragg::agg_png(f, width = 1080, height = 720, res = 150); grDevices::dev.control("enable") }
for (l in L) {
  t0 <- Sys.time(); env <- new.env(parent = globalenv()); n <- 0
  fail <- function(...) { bad <<- bad + 1; cat("  ✗", l$id, ..., "\n") }
  if (nzchar(l$setup)) { r <- .learn$run(l$setup, env, TRUE); if (!is.null(r$error)) fail("setup:", r$error$text) }
  for (b in l$blocks) if (b$t == "run") {
    n <- n + 1; canvas(sprintf("%s-run%d", l$id, n)); r <- .learn$run(b$code, env); invisible(dev.off()); want <- grepl("# 這段會出錯", b$code, fixed = TRUE)
    if (show) cat(sprintf("── %s run%d %s\n%s\n", l$id, n, b$title, brief(r)))
    if (is.null(r$error) == want) fail(sprintf("run%d:", n), if (is.null(r$error)) "應該要出錯卻沒有" else r$error$text)
  }
  for (x in l$tries) {
    canvas(paste0(x$id, "-start")); s <- .learn$check(x$start, x$check, l$setup); invisible(dev.off())
    if (s$passed) fail(x$id, "起始碼直接就過關了")
    canvas(x$id); r <- .learn$check(x$sol, x$check, l$setup); invisible(dev.off()); invisible(jsonlite::fromJSON(.learn$json(r)))
    msgs <- paste(vapply(r$checks, function(c) paste0(if (c[[1]]) "○" else "×", c[[2]]), ""), collapse = " / ")
    if (show) cat(sprintf("── %s %s 解答\n%s\n   %s\n   起始碼：%s\n", x$id, x$title, brief(r), msgs, if (!is.null(s$error)) paste(s$error$text, "|", s$error$zh) else paste(vapply(Filter(function(c) !c[[1]], s$checks), `[[`, "", 2), collapse = " / ")))
    if (!r$passed) fail(x$id, "解答沒過：", if (!is.null(r$error)) r$error$text else msgs)
  }
  cat(sprintf("%s %s：%d 段範例、%d 題練習、%d 題選擇，%.1fs\n", l$id, l$title, n, length(l$tries), length(l$quiz), as.numeric(difftime(Sys.time(), t0, units = "secs"))))
}
cat(if (bad) sprintf("有 %d 個問題\n", bad) else "全部通過\n"); quit(status = as.integer(bad > 0))

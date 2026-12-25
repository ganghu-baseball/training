# 平台的 R 執行與批改函式庫。瀏覽器（webR）和 tools/verify.R 用同一份。
.learn <- new.env()
local({
  st <- new.env()
  st$res <- list()

  # ── 小工具 ──────────────────────────────────────────────────

  js_str <- function(s) {
    s <- enc2utf8(as.character(s)); s[is.na(s)] <- "NA"
    s <- gsub("\033\\[[0-9;]*[A-Za-z]", "", s)
    s <- gsub("\\", "\\\\", s, fixed = TRUE); s <- gsub("\"", "\\\"", s, fixed = TRUE)
    s <- gsub("\n", "\\n", s, fixed = TRUE); s <- gsub("\t", "\\t", s, fixed = TRUE); s <- gsub("\r", "", s, fixed = TRUE)
    paste0("\"", gsub("[\001-\037]", "", s), "\"")
  }
  json <- function(x) {
    if (is.null(x)) "null"
    else if (is.list(x)) {
      v <- vapply(x, json, "", USE.NAMES = FALSE)
      if (is.null(names(x))) paste0("[", paste(v, collapse = ","), "]") else paste0("{", paste(js_str(names(x)), v, sep = ":", collapse = ","), "}")
    }
    else if (length(x) != 1) paste0("[", paste(vapply(x, json, "", USE.NAMES = FALSE), collapse = ","), "]")
    else if (is.logical(x)) if (is.na(x)) "null" else if (x) "true" else "false"
    else if (is.numeric(x)) if (is.finite(x)) format(x, digits = 15) else "null"
    else js_str(x)
  }
  html <- function(s) {
    s <- enc2utf8(as.character(s))
    gsub(">", "&gt;", gsub("<", "&lt;", gsub("&", "&amp;", s, fixed = TRUE), fixed = TRUE), fixed = TRUE)
  }
  # 用編輯距離找出最像的名字
  near <- function(x, pool, cut = 0.45) {
    pool <- unique(pool[nzchar(pool)]); if (!length(pool) || !nzchar(x)) return(NULL)
    d <- utils::adist(x, pool, ignore.case = TRUE)[1, ] / pmax(nchar(x), nchar(pool))
    if (min(d) <= cut) pool[which.min(d)]
  }
  short <- function(v, n = 80) {
    s <- tryCatch({
      if (is.data.frame(v)) sprintf("資料表 %d 列 × %d 欄", nrow(v), ncol(v))
      else if (is.function(v)) "一個函式"
      else if (is.null(v)) "NULL"
      else if (is.numeric(v) && !is.factor(v)) { x <- trimws(vapply(utils::head(unname(v), 12), function(a) format(a, digits = 4), "")); if (length(v) == 1) x else paste0("c(", paste(x, collapse = ", "), if (length(v) > 12) ", …" else "", ")") }
      else if (is.character(v) || is.factor(v)) { x <- paste0("\"", utils::head(as.character(v), 8), "\""); if (length(v) == 1) x else paste0("c(", paste(x, collapse = ", "), if (length(v) > 8) ", …" else "", ")") }
      else paste(deparse(v, nlines = 2), collapse = " ")
    }, error = function(e) class(v)[1])
    s <- gsub("\\s+", " ", s)
    if (nchar(s) <= n) s else paste0(substr(s, 1, n - 1), "…")
  }

  # ── 資料表 → HTML（像 RStudio 一樣，欄名下面標型態）─────────────────

  type_of <- function(x) {
    if (inherits(x, "factor")) "fct" else if (inherits(x, "Date")) "date" else if (inherits(x, "POSIXct")) "dttm" else if (inherits(x, "difftime")) "time"
    else if (is.list(x)) "list" else if (is.integer(x)) "int" else if (is.numeric(x)) "dbl" else if (is.logical(x)) "lgl" else if (is.character(x)) "chr" else class(x)[1]
  }
  cell_text <- function(x) {
    if (is.list(x) && !inherits(x, "POSIXlt")) return(vapply(x, function(v) if (is.null(v)) "<NULL>" else if (is.data.frame(v)) sprintf("<表 %d × %d>", nrow(v), ncol(v)) else if (is.list(v)) sprintf("<list %d>", length(v)) else if (length(v) == 1) as.character(v) else sprintf("<%s %d>", type_of(v), length(v)), ""))
    if (is.numeric(x) && !inherits(x, c("Date", "POSIXct", "difftime", "factor"))) {
      y <- x[is.finite(x)]
      if (length(y) && all(y == round(y)) && max(abs(y)) < 1e15) return(ifelse(is.na(x), NA, format(x, scientific = FALSE, trim = TRUE, nsmall = 0)))
      return(ifelse(is.na(x), NA, trimws(format(x, digits = 4, scientific = if (length(y) && max(abs(y)) < 1e7) FALSE else NA))))
    }
    as.character(x)
  }
  table_html <- function(d) {
    g <- if (inherits(d, "grouped_df")) setdiff(names(attr(d, "groups")), ".rows") else NULL
    n <- nrow(d); at <- if (n > 16) c(1:8, (n - 7):n) else seq_len(n)
    rn <- attr(d, "row.names")[at]
    cols <- as.list(d)[seq_len(min(ncol(d), 40))]
    num <- vapply(cols, function(x) is.numeric(x) && !inherits(x, c("Date", "POSIXct", "factor")), NA)
    txt <- lapply(cols, function(x) { v <- cell_text(x[at]); ifelse(is.na(v), "<i class=\"na\">NA</i>", html(v)) })
    ln <- vapply(seq_along(at), function(i) paste0("<tr><th>", html(rn[i]), "</th>", paste0("<td", ifelse(num, " class=\"num\"", ""), ">", vapply(txt, function(v) v[i], ""), "</td>", collapse = ""), "</tr>"), "")
    if (n > 16) ln <- append(ln, paste0("<tr class=\"gap\"><th>⋮</th>", strrep("<td>⋮</td>", length(cols)), "</tr>"), 8)
    list(k = "table",
      html = paste0("<table><thead><tr><th></th>", paste0("<th", ifelse(num, " class=\"num\"", ""), ">", html(names(cols)), "<small>", vapply(cols, type_of, ""), "</small></th>", collapse = ""), "</tr></thead><tbody>", paste(ln, collapse = ""), "</tbody></table>"),
      note = paste0(if (n > 16 || ncol(d) > 40) sprintf("%s 列 × %d 欄", format(n, big.mark = ","), ncol(d)) else "", if (length(g)) sprintf("%s依 %s 分組", if (n > 16) "，" else "", paste(g, collapse = "、")) else ""))
  }

  # ── 錯誤訊息的白話說明 ─────────────────────────────────────────

  CJK <- c("，" = ",", "。" = ".", "：" = ":", "；" = ";", "（" = "(", "）" = ")", "「" = "\"", "」" = "\"", "“" = "\"", "”" = "\"", "‘" = "'", "’" = "'", "＝" = "=", "　" = " ", "＋" = "+", "－" = "-", "！" = "!", "＜" = "<", "＞" = ">")
  frames <- function(env) Filter(function(k) !startsWith(k, ".") && is.data.frame(get(k, envir = env)), ls(env))
  all_cols <- function(env) unique(unlist(lapply(frames(env), function(k) names(get(k, envir = env)))))
  explain <- function(m, src, line, env, syntax = FALSE) {
    has <- function(p) grepl(p, m, perl = TRUE)
    pick <- function(p) { x <- regmatches(m, regexec(p, m, perl = TRUE))[[1]]; if (length(x) > 1) x[2] else "" }
    if (syntax) {
      ln <- if (!is.na(line)) strsplit(src, "\n", fixed = TRUE)[[1]][line] else src
      code <- gsub("(\"[^\"]*\"|'[^']*'|#.*)", "", ln)
      hit <- names(CJK)[vapply(names(CJK), grepl, NA, x = code, fixed = TRUE)]
      if (length(hit)) return(sprintf("這一行有全形符號「%s」。程式只認得半形的 %s，把輸入法切到英文再打一次。", hit[1], CJK[[hit[1]]]))
      if (has("pipe operator requires a function call")) return(if (grepl("^\\s*\\.\\.\\.", code)) "程式裡還有 ... 沒有換掉，把它改成你的答案。" else "|> 的後面要接函式，而且要有括號，例如 |> head()。")
      if (has("unexpected end of input")) return("程式沒寫完：有括號或引號只開沒關，或最後一行以 |>、+、逗號結尾。")
      if (has("INCOMPLETE_STRING")) return("文字的引號只有開頭沒有結尾，補上另一個引號。")
      if (has("unexpected '\\)'|unexpected '\\}'|unexpected '\\]'")) return("右括號多了一個，或前面少了東西，例如逗號後面忘了寫內容。")
      if (has("unexpected ','")) return("逗號出現在不該有的地方，常見原因是前面的括號已經關起來了。")
      if (has("unexpected '='")) return("這裡不能用 =。想比較有沒有相等要用 ==；想存東西用 <-。")
      if (has("<text>:[0-9]+:[1-9]: unexpected (symbol|numeric constant|string constant)") && !is.na(line) && line > 1) return("問題通常在上一行：少了右括號、逗號，或那一行還沒寫完。")
      if (has("unexpected (symbol|numeric constant|string constant)")) return("兩個東西中間少了逗號或運算符號，或兩句程式寫在同一行。")
      if (has("unexpected '\\+'|unexpected '\\|>'|unexpected SPECIAL|unexpected 'PIPE'")) return("+、|>、%>% 不能放在一行的開頭，要放在上一行的最後面。")
      if (has("unexpected 'else'")) return("else 要跟前一個 } 寫在同一行：} else {。")
      return("R 看不懂這一行的寫法。常見原因：少了括號、引號或逗號，也可能是上一行沒寫完。")
    }
    if (has("'\\.\\.\\.' used in an incorrect context|cannot coerce type '\\.\\.\\.'|incorrect context: the current call has no '\\.\\.\\.'")) return("程式裡還有 ... 沒有換掉，把它改成你的答案。")
    if (has("there is no package called")) { p <- pick("no package called .([A-Za-z0-9.]+)"); return(sprintf("沒有 %s 這個套件。先檢查有沒有拼錯；在自己的電腦上要先 install.packages(\"%s\")。", p, p)) }
    if (has("could not find function")) {
      f <- pick("could not find function \"([^\"]+)\"")
      home <- c(filter = "dplyr", mutate = "dplyr", group_by = "dplyr", summarise = "dplyr", summarize = "dplyr", arrange = "dplyr", select = "dplyr", left_join = "dplyr", glimpse = "dplyr", ggplot = "ggplot2", aes = "ggplot2", read_csv = "readr", pivot_longer = "tidyr", pivot_wider = "tidyr", str_detect = "stringr", str_replace = "stringr", map = "purrr", tidy = "broom", fromJSON = "jsonlite", lmer = "lme4", glmer = "lme4", ymd = "lubridate", tibble = "tibble")
      if (f %in% names(home)) return(sprintf("找不到函式 %s()。它在 %s 套件裡，前面要先寫 library(%s)。", f, home[[f]], home[[f]]))
      k <- near(f, c(ls(env), unlist(lapply(search(), ls))), 0.34)
      return(sprintf("找不到函式 %s()。%s", f, if (is.null(k)) "檢查拼字和大小寫，或是不是忘了先執行 library()。" else sprintf("最像的是 %s()，是不是打錯了？", k)))
    }
    if (has("object '[^']+' not found|object .[^ ]+. not found")) {
      x <- pick("object .([^'’]+). not found")
      k <- near(x, c(ls(env), all_cols(env)))
      if (!is.null(k) && k != x) return(sprintf("R 不認得「%s」。最像的名字是 %s，大小寫也要一模一樣。", x, k))
      if (x %in% all_cols(env) && grepl("\\bfilter\\(", src) && !"package:dplyr" %in% search()) return("忘了先寫 library(dplyr)。R 自己也有一個 filter()，做的是別的事，所以才會說找不到欄位。")
      if (x %in% all_cols(env)) return(sprintf("「%s」是資料表裡的欄位，要用 資料表$%s，或放在 filter()、mutate() 這類函式裡面。", x, x))
      return(sprintf("R 不認得「%s」這個名字。如果它是文字，要加引號；如果是變數，要先用 <- 存過才能用。", x))
    }
    if (has("Column.*(doesn't exist|not found)|columns that don't exist|Can't (subset|select|find) columns")) {
      x <- pick("(?:Column |✖ Column )[`']?([^`' ]+)[`']? "); k <- near(x, all_cols(env), 0.5)
      return(paste0("找不到這個欄位，大小寫要一模一樣。", if (!is.null(k)) sprintf("最像的是「%s」。", k) else "用 names(資料表) 看看有哪些欄位。"))
    }
    if (has("non-numeric argument")) return("把文字拿來算數了。先用 as.numeric() 轉成數字，或檢查是不是多了引號。")
    if (has("argument is of length zero")) return("if 的條件是空的。常見原因是欄位名稱打錯，拿到 NULL。")
    if (has("missing value where TRUE/FALSE needed")) return("if 的條件算出來是 NA（缺值），R 不知道要不要做。先用 is.na() 處理缺值。")
    if (has("the condition has length > 1")) return("if 一次只能判斷一個值。要判斷一整串，改用 ifelse() 或 case_when()。")
    if (has("subscript out of bounds")) return("位置或名字超出範圍。用 length() 看有幾個，用 names() 看有哪些名字。")
    if (has("\\$ operator is invalid for atomic vectors")) return("$ 只能用在資料表或 list。這個東西是一般的向量，要用 [ ] 取值。")
    if (has("of type 'closure' is not subsettable")) return("你把函式當成資料來取值了。可能是變數名稱跟函式撞名，或忘了先把資料存進這個名字。")
    if (has("attempt to apply non-function")) return("你在不是函式的東西後面加了 ( )，中間可能少了乘號 * 或逗號。")
    if (has("cannot open (file|the connection)|does not exist in current working directory|path does not exist")) {
      have <- list.files(pattern = "\\.(csv|json)$"); x <- pick("'([^']+\\.(?:csv|json))'"); k <- near(x, have, 0.5)
      return(paste0("找不到這個檔案。", if (!is.null(k)) sprintf("是不是要打開 %s？", k) else sprintf("現在可以用的檔案：%s", paste(have, collapse = "、"))))
    }
    if (has("differing number of rows|must be size|Can't recycle|replacement has \\d+ rows?")) return("兩邊的資料數量不一樣。用 length() 或 nrow() 看看各有幾筆。")
    if (has("unused argument")) return("給了函式不認得的參數，檢查參數名稱有沒有拼錯，或 = 有沒有寫成 ==。")
    if (has("argument .* is missing, with no default")) return("函式少給了參數，看看括號裡還缺哪一個。")
    if (has("We detected a named input|Did you mean .*==")) return("filter() 裡要用兩個等號 == 來比較，不是一個 =。")
    if (has("no applicable method")) return("這個函式不能用在這種資料上。用 class() 看看它是什麼，常見原因是少了前一步，或把資料表和向量搞混。")
    if (has("must be.*(data frame|numeric|character|logical|vector)")) return("給函式的資料型態不對。用 class() 檢查每個東西是什麼。")
    if (has("near \"")) return(sprintf("資料庫看不懂這句 SQL，問題出在「%s」附近。檢查逗號、引號和關鍵字的順序。", pick("near \"([^\"]+)\"")))
    if (has("no such (column|table)")) return("資料庫裡沒有這個欄位或表格，檢查拼字。")
    if (has("reached elapsed time limit|interrupted")) return("已經停止。")
    "讀錯誤訊息的最後一段：通常會說是哪個函式、哪個值有問題。看不懂可以按「問助教」。"
  }

  # ── 執行 ─────────────────────────────────────────────────────

  is_plot <- function(v) inherits(v, c("gg", "ggplot", "ggplot2::ggplot"))
  run <- function(src, env, quiet = FALSE) {
    out <- list(parts = list(), error = NULL)
    say <- function(k, s) if (length(s) && any(nzchar(s))) out$parts[[length(out$parts) + 1]] <<- list(k = k, text = paste(s, collapse = "\n"))
    ex <- tryCatch(parse(text = src, keep.source = TRUE, encoding = "UTF-8"), error = function(e) e)
    if (inherits(ex, "error")) {
      m <- conditionMessage(ex); at <- regmatches(m, regexec("<text>:([0-9]+):[0-9]+: ([^\n]*)", m))[[1]]
      if (!length(at)) { q <- regmatches(m, regexec("^(.*) \\(<text>:([0-9]+):[0-9]+\\)", m))[[1]]; if (length(q)) at <- c("", q[3], q[2]) }
      ln <- if (length(at)) min(as.integer(at[2]), length(strsplit(src, "\n", fixed = TRUE)[[1]])) else NA
      code <- if (is.na(ln)) "" else trimws(strsplit(src, "\n", fixed = TRUE)[[1]][ln])
      tx <- if (length(at)) paste0("Error: ", at[3]) else m
      out$error <- list(type = "SyntaxError", text = tx, line = if (is.na(ln)) NULL else ln, code = code, zh = explain(m, src, ln, env, TRUE))
      return(out)
    }
    sr <- attr(ex, "srcref"); st$last <- NULL
    for (i in seq_along(ex)) {
      line <- if (is.null(sr)) NA else sr[[i]][1]
      con <- textConnection("cap", "w", local = TRUE, encoding = "UTF-8"); sink(con); notes <- character()
      r <- tryCatch(withCallingHandlers({
        v <- withVisible(eval(ex[[i]], env)); show <- v$visible && !quiet; what <- "none"
        if (is_plot(v$value) && v$visible) { st$last <- v$value; print(v$value); what <- "plot" }
        else if (show && is.data.frame(v$value)) what <- "table"
        else if (show) { if (isS4(v$value) && !inherits(v$value, "S7_object")) methods::show(v$value) else print(v$value) }
        list(v = v$value, what = what)
      }, warning = function(w) { notes <<- c(notes, paste0("警告：", conditionMessage(w), if (grepl("NAs introduced by coercion", conditionMessage(w))) "（有些文字轉不成數字，變成 NA 了）" else "")); invokeRestart("muffleWarning") },
         packageStartupMessage = function(m) invokeRestart("muffleMessage"),
         message = function(m) { notes <<- c(notes, sub("\n$", "", conditionMessage(m))); invokeRestart("muffleMessage") }),
        error = function(e) e, interrupt = function(e) simpleError("interrupted"))
      sink(); close(con)
      if (!quiet) { say("text", cap); say("note", notes) }
      if (inherits(r, "error")) {
        m <- tryCatch(conditionMessage(r), error = function(e) "錯誤"); cl <- conditionCall(r)
        cl <- if (is.null(cl) || inherits(r, "rlang_error")) "" else paste(deparse(cl, nlines = 1), collapse = "")
        if (grepl("^eval\\(|^withVisible|^doTryCatch", cl)) cl <- ""
        tx <- paste0("Error", if (nzchar(cl)) paste0(" in ", substr(cl, 1, 60)) else "", ": ", m)
        code <- if (is.na(line)) "" else trimws(strsplit(src, "\n", fixed = TRUE)[[1]][line])
        out$error <- list(type = class(r)[1], text = substr(tx, 1, 700), line = if (is.na(line)) NULL else line, code = code, zh = explain(m, src, line, env))
        return(out)
      }
      if (r$what == "table") out$parts[[length(out$parts) + 1]] <- table_html(r$v)
    }
    out
  }

  # ── 批改工具（@check 裡面可以直接叫）───────────────────────────────

  halt <- function() stop(structure(class = c("learn_stop", "error", "condition"), list(message = "stop", call = NULL)))
  rec <- function(good, msg) { st$res[[length(st$res) + 1]] <- list(isTRUE(good), msg); invisible(isTRUE(good)) }
  same <- function(a, b, tol) {
    if (is.data.frame(a) || is.data.frame(b)) return(is.data.frame(a) && is.data.frame(b) && identical(dim(a), dim(b)) && all(mapply(same, a, b, tol)))
    if (is.list(a) || is.list(b)) return(is.list(a) && is.list(b) && length(a) == length(b) && all(mapply(same, a, b, tol)))
    if (length(a) != length(b)) return(FALSE)
    if (is.factor(a)) a <- as.character(a); if (is.factor(b)) b <- as.character(b)
    if (is.numeric(a) && is.numeric(b)) return(all((is.na(a) & is.na(b)) | (!is.na(a) & !is.na(b) & (a == b | abs(a - b) <= tol))))
    if (is.logical(a) != is.logical(b)) return(FALSE)
    if (is.numeric(a) != is.numeric(b) && !inherits(a, "Date")) return(FALSE)
    identical(as.vector(unname(as.character(a))), as.vector(unname(as.character(b))))
  }
  tools <- list(
    ok = function(cond, good, bad = good) rec(cond, if (isTRUE(cond)) good else bad),
    need = function(name) {
      e <- st$env
      if (!exists(name, envir = e, inherits = FALSE)) {
        k <- near(name, ls(e)); rec(FALSE, paste0("找不到 ", name, if (is.null(k)) "，請把結果存進這個名字" else sprintf("，你是不是寫成 %s 了？", k))); halt()
      }
      get(name, envir = e, inherits = FALSE)
    },
    eq = function(name, want, tol = 1e-6, msg = NULL) {
      by <- is.character(name) && length(name) == 1 && make.names(name) == name
      v <- if (by) tools$need(name) else name; lab <- if (by) name else "結果"; good <- same(v, want, tol)
      rec(good, if (!is.null(msg)) msg else if (good) sprintf("%s 正確：%s", lab, short(v)) else sprintf("%s 現在是 %s，跟答案不一樣", lab, short(v)))
    },
    fn = function(name, args, want, tol = 1e-6) {
      f <- tools$need(name)
      if (!is.function(f)) { rec(FALSE, sprintf("%s 要是一個函式，用 %s <- function(...) 開頭", name, name)); halt() }
      args <- if (is.list(args) && !is.data.frame(args)) args else list(args)
      shown <- sprintf("%s(%s)", name, paste(vapply(args, short, "", 40), collapse = ", "))
      got <- tryCatch(do.call(f, args), error = function(e) { rec(FALSE, sprintf("%s 執行時出錯：%s", shown, conditionMessage(e))); halt() })
      good <- same(got, want, tol)
      rec(good, if (good) sprintf("%s → %s", shown, short(got)) else sprintf("%s 得到 %s，應該是 %s", shown, short(got), short(want)))
    },
    printed = function(...) for (t in c(...)) { hit <- grepl(gsub("\\s+", "", t), gsub("\\s+", "", st$out), fixed = TRUE); rec(hit, sprintf(if (hit) "印出了「%s」" else "畫面上還沒看到「%s」", t)) },
    uses = function(pattern, what) { hit <- grepl(pattern, gsub("#[^\n]*", "", st$src), perl = TRUE); rec(hit, paste0(if (hit) "有用到 " else "這題要練習用 ", what)) },
    tbl = function(name, rows = NULL, cols = NULL) {
      d <- tools$need(name)
      if (!is.data.frame(d)) { rec(FALSE, sprintf("%s 應該是資料表，現在是 %s", name, class(d)[1])); halt() }
      miss <- setdiff(cols, names(d))
      if (length(miss)) { rec(FALSE, sprintf("%s 少了欄位 %s；現在有 %s", name, paste(miss, collapse = ", "), paste(names(d), collapse = ", "))); halt() }
      if (!is.null(rows) && nrow(d) != rows) { rec(FALSE, sprintf("%s 應該有 %d 列，現在有 %d 列", name, as.integer(rows), nrow(d))); halt() }
      rec(TRUE, sprintf("%s：%d 列 × %d 欄", name, nrow(d), ncol(d))); d
    },
    col = function(name, c, want, tol = 1e-6, msg = NULL) {
      d <- tools$need(name)
      if (!is.data.frame(d) || !c %in% names(d)) { rec(FALSE, sprintf("%s 裡還沒有 %s 這一欄", name, c)); halt() }
      a <- d[[c]]; b <- want
      if (length(a) != length(b)) return(rec(FALSE, sprintf("%s 應該有 %d 列，現在有 %d 列", name, length(b), length(a))))
      if (is.numeric(b) && is.numeric(a)) hit <- (is.na(a) & is.na(b)) | (!is.na(a) & !is.na(b) & (a == b | abs(a - b) <= tol))
      else hit <- (is.na(a) & is.na(b)) | (!is.na(a) & !is.na(b) & as.character(a) == as.character(b))
      if (all(hit)) return(rec(TRUE, sprintf("%s 這一欄 %s 列都正確", c, format(length(b), big.mark = ","))))
      i <- which(!hit)[1]
      rec(FALSE, paste0(sprintf("%s 有 %d 列不對，例如第 %d 列現在是 %s，應該是 %s", c, sum(!hit), i, short(a[i]), short(b[i])), if (is.null(msg)) "" else paste0("。", msg)))
    },
    # 拿到學生最後畫的 ggplot；gl(i) 是第 i 層算好的座標
    gg = function() { if (is.null(st$last)) { rec(FALSE, "還沒有畫出圖來。如果圖存進了變數，最後要再寫一次變數名稱"); halt() }; st$last },
    gl = function(i = 1) suppressWarnings(ggplot2::layer_data(tools$gg(), i)),
    geoms = function() vapply(tools$gg()$layers, function(l) class(l$geom)[1], ""),
    lab = function(k) { p <- tools$gg(); v <- tryCatch(ggplot2::ggplot_build(p)$plot$labels[[k]], error = function(e) p$labels[[k]]); if (is.null(v)) "" else paste(as.character(v), collapse = " ") }
  )

  check <- function(src, check_src, setup) {
    env <- new.env(parent = globalenv())
    if (nzchar(setup)) { pre <- run(setup, env, TRUE); if (!is.null(pre$error)) return(c(pre, list(checks = list(), passed = FALSE))) }
    r <- run(src, env)
    if (!is.null(r$error)) return(c(r, list(checks = list(), passed = FALSE)))
    st$res <- list(); st$env <- env; st$src <- src
    st$out <- paste(vapply(r$parts, function(p) if (p$k == "table") gsub("<[^>]+>", " ", p$html) else p$text, ""), collapse = "\n")
    box <- list2env(tools, parent = env)
    sink(nullfile())
    tryCatch(suppressWarnings(suppressMessages(eval(parse(text = check_src, encoding = "UTF-8"), new.env(parent = box)))), learn_stop = function(e) NULL,
      error = function(e) st$res[[length(st$res) + 1]] <- list(FALSE, paste("還不能檢查這一題：", conditionMessage(e))))
    sink()
    r$checks <- st$res; r$passed <- length(st$res) > 0 && all(vapply(st$res, `[[`, NA, 1)); r
  }

  variables <- function(env) lapply(Filter(function(k) !is.function(get(k, envir = env)), ls(env)), function(k) {
    v <- get(k, envir = env)
    list(k, if (is.data.frame(v)) "資料表" else class(v)[1], if (is.data.frame(v)) sprintf("%s 列 × %d 欄", format(nrow(v), big.mark = ","), ncol(v)) else if (length(v) > 1) sprintf("%s 個", format(length(v), big.mark = ",")) else short(v, 40))
  })

  prepare <- function() {
    options(width = 78, cli.num_colors = 1L, crayon.enabled = FALSE, cli.unicode = TRUE, pillar.bold = FALSE, readr.show_col_types = FALSE, dplyr.summarise.inform = FALSE, warn = 1, digits = 7, scipen = 6)
    Sys.setenv(TZ = "Asia/Taipei")
  }
  list2env(list(run = run, check = check, json = json, variables = variables, prepare = prepare), .learn)
})

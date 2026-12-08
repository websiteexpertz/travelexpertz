import Foundation
import PDFKit

// Read-only extraction from a downloaded Railway Board PDF. Coordinates keep
// class and event text in its own train column. Review raw rows before import.
struct Column: Codable {
    let trainNumber: String
    let page: Int
    let name: String
    let rawClasses: String
    let rawDays: String
    let rows: [Row]
}

struct Row: Codable {
    let clock: String
    let left: String
}

let args = Array(CommandLine.arguments.dropFirst())
guard let path = args.first, let doc = PDFDocument(url: URL(fileURLWithPath: path)) else {
    FileHandle.standardError.write(Data("Usage: swift extract-railway-board-table.swift FILE.pdf [TRAIN ...]\n".utf8))
    exit(2)
}
let requested = Set(args.dropFirst())
let trainPattern = try! NSRegularExpression(pattern: "(?<![0-9])[0-9]{5}(?![0-9])")
let clockPattern = try! NSRegularExpression(pattern: "(?<![0-9])[0-2][0-9]\\.[0-5][0-9](?![0-9])")

func tokens(_ re: NSRegularExpression, _ text: String) -> Set<String> {
    Set(re.matches(in: text, range: NSRange(text.startIndex..., in: text)).compactMap {
        Range($0.range, in: text).map { String(text[$0]) }
    })
}

func box(_ selection: PDFSelection, _ page: PDFPage) -> CGRect {
    selection.bounds(for: page)
}

func selected(_ page: PDFPage, _ x0: CGFloat, _ x1: CGFloat, _ y0: CGFloat, _ y1: CGFloat) -> String {
    guard x1 > x0, y1 > y0 else { return "" }
    return page.selection(for: CGRect(x: x0, y: y0, width: x1 - x0, height: y1 - y0))?.string ?? ""
}

var output: [Column] = []
for i in 0..<doc.pageCount {
    guard let page = doc.page(at: i), let text = page.string else { continue }
    let headers = doc.findString("Train Number", withOptions: []).filter { $0.pages.first == page }
    let classes = doc.findString("Class of accommodation", withOptions: []).filter { $0.pages.first == page }
    let from = doc.findString("From Table No.", withOptions: []).filter { $0.pages.first == page }
    let days = doc.findString("Days of departure", withOptions: []).filter { $0.pages.first == page }
    let numbers = tokens(trainPattern, text)
    let pageBounds = page.bounds(for: .mediaBox)
    for header in headers {
        let headerBox = box(header, page)
        let classLabel = classes.filter { box($0,page).midY < headerBox.midY }
            .max { box($0,page).midY < box($1,page).midY }
        guard let classLabel else { continue }
        let classBox = box(classLabel,page)
        let fromLabel = from.filter { box($0,page).midY < classBox.midY }
            .max { box($0,page).midY < box($1,page).midY }
        let dayLabel = days.filter { box($0,page).midY < classBox.midY }
            .max { box($0,page).midY < box($1,page).midY }
        guard let fromLabel, let dayLabel else { continue }
        let candidates = numbers.flatMap { number in
            doc.findString(number, withOptions: []).filter {
                $0.pages.first == page && box($0,page).minX > headerBox.maxX
                && abs(box($0,page).midY - headerBox.midY) < 14
                && box($0,page).midY > classBox.maxY
            }.map { (number, box($0, page)) }
        }.sorted { $0.1.midX < $1.1.midX }
        guard !candidates.isEmpty else { continue }
        let firstX = candidates[0].1.midX
        let leftEnd = firstX - 13
        let bottom = pageBounds.minY + 24
        let dateBox = box(dayLabel,page)
        let clockValues = requested.isEmpty ? [] : Array(tokens(clockPattern, text))
        let clocks = clockValues.flatMap { time in
            doc.findString(time,withOptions: []).filter {
                $0.pages.first == page && box($0,page).midY < dateBox.minY - 8
                && box($0,page).midY > bottom
            }.map { (time, box($0,page)) }
        }
        for (number, bounds) in candidates where requested.isEmpty || requested.contains(number) {
            let x = bounds.midX
            // Multi-number or superscript markers need manual review. Avoid merging adjacent columns.
            let previous = candidates.filter { $0.1.midX < x - 4 }.last?.1.midX
            let next = candidates.first { $0.1.midX > x + 4 }?.1.midX
            let x0 = max(x - 19, previous.map { ($0+x)/2 } ?? x-19) + 0.5
            let x1 = min(x + 19, next.map { ($0+x)/2 } ?? x+19) - 0.5
            let rawClasses = selected(page,x0,x1,box(fromLabel,page).maxY+0.4,min(headerBox.minY-1,bounds.minY-0.4))
            let rawDays = selected(page,x0,x1,dateBox.minY-12,dateBox.maxY+3)
            let name = selected(page,x0,x1,headerBox.maxY+0.4,min(pageBounds.maxY-10,headerBox.maxY+80))
            let rows = clocks.filter { $0.1.midX >= x0 && $0.1.midX <= x1 }.sorted { $0.1.midY > $1.1.midY }.map { clock, rect in
                Row(clock: clock, left: selected(page,pageBounds.minX,leftEnd,rect.midY-5,rect.midY+5))
            }
            output.append(Column(trainNumber:number,page:i+1,name:name,rawClasses:rawClasses,rawDays:rawDays,rows:rows))
        }
    }
}
let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
FileHandle.standardOutput.write(try encoder.encode(output))

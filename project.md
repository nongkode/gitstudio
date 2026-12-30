# How work is tracked in this repo

This repo has a project board behind it, so the owner can see how far each piece of work is. The board reads the issue field `สถานะ` (status). Your only job: **keep each issue's `สถานะ` true.** The system does the rest.

The owner may say "ป้ายสถานะ". That means this field, not a label.

| `สถานะ` value | Meaning                                                          | Set it when                                                        |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| `ความคิด`      | An idea noted down, no details yet                               | Owner says "อันนี้เป็นความคิดนะ": open an issue, the system sets it      |
| `รอคุย`        | Owner picked it up to get it done; details are being talked over | Owner says "หยิบอันนี้มาคุยกัน"                                        |
| `พร้อมทำ`      | Talked through; owner has not said go                            | Talk is done and owner says "โอเค พร้อม"                             |
| `รอคิว`        | Owner said go; waiting for a free slot under the day's limit     | Owner says "ทำอันนี้เลย" or "ลงมือได้"                                 |
| `กำลังทำ`      | Someone is really working on it now                              | Work actually starts, not before                                   |
| `รอรีวิว`       | Work finished, waiting for the owner's check; issue still open   | You finish; tell the owner what you did                            |
| `เสร็จแล้ว`     | Owner confirmed it is really done                                | Owner says "ผ่าน" or "ปิดได้": close the issue, the system sets it     |
| `ยกเลิก`       | Dropped, will not be done                                        | Owner says "ยกเลิก": set it, the system closes the issue              |

- When the owner says it, change the status right away and say so in a few words. Do not ask first.
- Ask back only when the owner's words could mean more than one status, e.g. "พร้อม หมายถึง พร้อมทำ ใช่ไหม".
- Before `รอคิว` the owner has not said go: do not start the work. Never close an issue before the owner confirms.

## How to change the status

```sh
# Read: find the entry whose issue_field_name is "สถานะ" and note its issue_field_id
gh api repos/{owner}/{repo}/issues/{number}/issue-field-values

# Change: put the real numbers in, and replace STATUS_NAME with the one value from the table that is true now.
# POST only (PUT wipes the issue's other fields).
gh api -X POST repos/{owner}/{repo}/issues/{number}/issue-field-values --input - <<'EOF'
{"issue_field_values":[{"field_id": FIELD_ID, "value": "STATUS_NAME"}]}
EOF
```

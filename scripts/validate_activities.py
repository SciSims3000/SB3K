"""Validate the SB3K catalogue and the question activities it lists."""

import json
import math
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read_object(path):
    with path.open(encoding="utf-8") as source:
        data = json.load(source)
    if not isinstance(data, dict):
        raise ValueError("expected a JSON object")
    return data


def required_text(data, key):
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{key} must be a non-empty string")
    return value


def objects(data, key, *, allow_empty=False):
    values = data.get(key)
    if (
        not isinstance(values, list)
        or (not values and not allow_empty)
        or any(not isinstance(value, dict) for value in values)
    ):
        raise ValueError(f"{key} must be an array of objects")
    return values


def validate_question(question, seen_ids):
    question_id = required_text(question, "id")
    if question_id in seen_ids:
        raise ValueError(f"duplicate question ID {question_id}")
    seen_ids.add(question_id)
    required_text(question, "question")
    if question.get("type") not in ("mcq", "multi_select", "short_answer", "number"):
        raise ValueError("type must be mcq, multi_select, short_answer or number")

    if question["type"] == "number":
        def valid_number(value):
            if type(value) not in (int, float):
                return False
            try:
                if not math.isfinite(value) or (value != 0 and not 1e-300 <= abs(value) <= 1e300):
                    return False
                mantissa = str(value).lower().split("e")[0]
                digits = re.sub(r"[^0-9]", "", mantissa).strip("0")
                return len(digits) <= 15
            except OverflowError:
                return False
        if ("options" in question or "answers" in question or
                not valid_number(question.get("answer")) or not valid_number(question.get("tolerance")) or
                question["tolerance"] < 0):
            raise ValueError("numerical answer requires a finite answer and non-negative tolerance")
    elif question["type"] == "short_answer":
        answers = question.get("answers")
        def normal(value):
            return unicodedata.normalize("NFC", " ".join(unicodedata.normalize("NFC", value).split()).lower())
        if ("answer" in question or "options" in question or not isinstance(answers, list)
                or not 1 <= len(answers) <= 10
                or any(not isinstance(a, str) or len(a.encode("utf-16-le")) // 2 > 200 or not normal(a) or len(normal(a).encode("utf-16-le")) // 2 > 200 for a in answers)
                or len({normal(a) for a in answers}) != len(answers)):
            raise ValueError("short answer requires 1–10 distinct accepted answers")
    else:
        options = question.get("options")
        if (
            not isinstance(options, list)
            or not 2 <= len(options) <= 6
            or any(not isinstance(option, str) or not option.strip() for option in options)
            or len(set(options)) != len(options)
        ):
            raise ValueError("options must contain at least two distinct non-empty strings")
        if question["type"] == "multi_select":
            answers = question.get("answers")
            if ("answer" in question or not isinstance(answers, list) or len(answers) < 2
                    or any(not isinstance(a, str) or a not in options for a in answers)
                    or len(set(answers)) != len(answers)):
                raise ValueError("answers must contain at least two distinct options")
        elif "answers" in question or required_text(question, "answer") not in options:
            raise ValueError("answer must match an option exactly")

    marks = question.get("marks")
    if type(marks) not in (int, float) or not 0 < marks < float("inf"):
        raise ValueError("marks must be a positive finite number")

    if "image" in question:
        image = question["image"]
        if not isinstance(image, dict):
            raise ValueError("image must be an object")
        src = required_text(image, "src")
        required_text(image, "alt")
        if "caption" in image:
            required_text(image, "caption")
        path = (ROOT / src).resolve()
        if (not src.startswith("activities/") or not path.is_relative_to(ROOT / "activities")
                or path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}
                or not path.is_file()):
            raise ValueError(f"image must point to an existing raster image under activities/ ({src})")

    if "curriculum" in question:
        outcome_ids = set()
        for outcome in objects(question, "curriculum", allow_empty=True):
            outcome_id = required_text(outcome, "id")
            required_text(outcome, "name")
            if outcome_id in outcome_ids:
                raise ValueError(f"duplicate curriculum ID {outcome_id} on this question")
            outcome_ids.add(outcome_id)


def main():
    try:
        entries = objects(read_object(ROOT / "activities/manifest.json"), "activities")
    except (OSError, ValueError) as error:
        print(f"activities/manifest.json: {error}", file=sys.stderr)
        return 1

    errors = []
    activity_ids = set()
    for index, entry in enumerate(entries, start=1):
        label = f"manifest entry {index}"
        try:
            activity_id = required_text(entry, "id")
            if activity_id in activity_ids:
                raise ValueError(f"duplicate activity ID {activity_id}")
            activity_ids.add(activity_id)

            relative_path = required_text(entry, "path")
            label = f"{label} ({relative_path})"
            path = (ROOT / relative_path).resolve()
            if (
                not relative_path.startswith("activities/")
                or not path.is_relative_to(ROOT / "activities")
                or path.suffix != ".json"
            ):
                raise ValueError("path must point to a JSON file under activities/")

            activity = read_object(path)
            for manifest_key, activity_key in (
                ("id", "activityId"), ("title", "title"),
                ("subject", "subject"), ("yearLevel", "yearLevel"),
            ):
                if required_text(entry, manifest_key) != required_text(activity, activity_key):
                    raise ValueError(f"manifest {manifest_key} must match activity {activity_key}")
            for key in ("topic", "version", "mode"):
                required_text(activity, key)
            if activity.get("settings", {}).get("timerMode", "untimed") not in ("untimed", "normal", "turbo", "insane"):
                raise ValueError("unsupported timer mode")

            question_ids = set()
            for number, question in enumerate(objects(activity, "questions"), start=1):
                try:
                    validate_question(question, question_ids)
                except ValueError as error:
                    errors.append(f"{label}, question {number}: {error}")
        except (OSError, ValueError) as error:
            errors.append(f"{label}: {error}")

    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    print(f"Validated {len(entries)} activities.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

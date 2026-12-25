/** Short enough to read, and touches most of what the analysis reports. */
export const EXAMPLE = `import json
import os


def can_publish(user, roles, draft):
    # Owners may always publish.
    if user.role in roles:
        return True
    else:
        return False


def load_settings(path, overrides={}):
    if not path in overrides:
        try:
            with open(path) as handle:
                settings = json.load(handle)
        except:
            pass
        else:
            if settings:
                if "theme" in settings:
                    return settings
    return None


def describe(status, retries):
    if status == None:
        raise ValueError(f"status is missing")
    elif retries > 3:
        return "failed"
    else:
        pass
        return "pending"
`;

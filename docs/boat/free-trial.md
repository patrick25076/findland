> ## Documentation Index
> Fetch the complete documentation index at: https://docs.boat.dev/llms.txt
> Use this file to discover all available pages before exploring further.

# Free trial

> The 7-day free trial: a card is required, 25 hours of compute, 2 sandboxes at once, 2-hour auto-stop, no large sizes. How it ends, how to cancel it, and how to lift the limits.

Your first plan starts with a free 7-day trial. Checkout asks for a card. **There is no free tier without a card.**

| Rule | Trial | After the first payment |
| - | - | - |
| Length | 7 days, then Stripe charges the plan | - |
| Card | Required at checkout | - |
| Compute | 25 hours in total, all sandboxes together | The plan's [included time](https://docs.boat.dev/pricing.md#plans) |
| Sandboxes at once | 2 | The plan's limit, 100 or more |
| Starts (create, fork, resume) | 5 per minute, 25 per hour, 75 per day | 12 / 60 / 200 or more |
| Auto-stop | Required, 2 hours maximum | Up to 30 days, or off |
| Sizes | `small` and `default` | All sizes. `xlarge` needs the \$100 plan or higher. |
| Saved snapshots | You cannot save new ones. The ones you have stay free. | 10 for every \$20 of plan per seat, never fewer than 10 |

* Stop, resume and fork do not reset the 25 hours.
* The 25 hours count VM time. The [AI credentials proxy](https://docs.boat.dev/ai-credentials.md#pricing) is not VM time: the wallet pays it, \$1 for each day it is on.
* During the trial, the wallet pays only the AI credentials proxy. You can add money only while the proxy is on, when your sandboxes used it in the last 7 days, or when the wallet is in debt.
* `GET /limits` shows the allowance in `trialComputeCapSeconds` and the time used in `creditUsedSeconds`.
* A resume gives the sandbox a new auto-stop window of 2 hours or less.
* The trial limits stay until the first plan payment. A wallet top-up does not end the trial and does not lift its limits.
* A change to another plan during the trial ends the trial. Stripe charges the new plan at once.
* `boat limits` shows the trial limits and the hours that you have left.

## Who gets a trial

* A person gets one trial. An account that subscribed before restarts the plan with no trial.
* Organizations get no trial. An organization plan is paid from the first day.
* During the trial, you can own one organization. End the trial to own up to 5.
* boat can refuse a trial to an identity that looks like a repeat sign-up. The error is `trial_blocked`. If this is wrong, [contact support](https://docs.boat.dev/support.md).

## End the trial early

Pay now to lift every trial limit at once:

1. Open [Dashboard > Billing](https://boat.dev/dashboard?tab=billing).
2. Click **Upgrade now**.

Stripe charges the plan price at once. The 7-day period then ends, and the first month starts that day.

Are you a member of an organization that pays? Then switch to it with `boat org switch <org>`. Its sandboxes do not use your trial limits.

## Cancel the trial

| How | What happens | Charge |
| - | - | - |
| **Cancel trial** on [Dashboard > Billing](https://boat.dev/dashboard?tab=billing) | The trial ends now. boat stops your running sandboxes. Their disks stay. | None |
| Cancel in the Stripe portal (`boat billing portal`) | The trial runs until its end date, then ends. | None |

After a cancel, **Upgrade now** no longer works. To keep using boat, subscribe again from the Billing tab. You get no second trial.

## Errors you can get during the trial

| Status | Code | Cause | Fix |
| - | - | - | - |
| `400` | `trial_auto_stop_required` | No auto-stop, or an auto-stop above 2 hours | Set `--ttl 7200` or less, or end the trial. |
| `403` | `trial_machine_class_not_allowed` | You asked for `large` | Use `default`, or end the trial. |
| `403` | `trial_saved_snapshots_not_allowed` | You saved a snapshot | End the trial. |
| `400` | `trial_one_organization` | You created a second organization | End the trial. |
| `429` | `limit_reached` | 2 sandboxes already run | Stop one, or end the trial. |
| `429` | `rate_limited` | 5 starts in the last minute, 25 in the last hour, or 75 in the last day | Wait, or end the trial. |
| `429` | `trial_compute_limit_reached` | You used the 25 hours | End the trial. |

For every limit and error after the trial, read [Limits and errors](https://docs.boat.dev/limits.md).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.
// BarrierCheck customer-facing rectification guidance library.
// Version-controlled advice for the customer report.
// The inspection rule engine remains the source of the actual pass/fail decision.
(function () {
  "use strict";

  window.BARRIER_CHECK_RECTIFICATION_LIBRARY = {
    schemaVersion: "1.0",
    contentVersion: "2026-12-29-smart1",
    jurisdiction: "Queensland",
    status: "draft-for-review",
    reportPolicy: {
      purpose: "Explain to the customer what is wrong, why it matters and possible ways the item may be rectified.",
      notForDecisionMaking: "This library does not determine compliance. Compliance is determined by the inspection rule engine and the inspector's assessment.",
      productPolicy: "Use generic product or repair types only. Do not name brands, retailers, affiliate products or products in which the inspector has a commercial or financial interest.",
      rectificationDisclaimer: "Possible rectification options are examples only. The selected repair must suit the actual barrier and site conditions, satisfy all applicable pool safety requirements, and be confirmed by inspection after the work is complete.",
      standardsCopyrightPolicy: "Use a plain-English requirement summary and exact clause reference. Avoid reproducing substantial Standards Australia text in customer reports."
    },
    sourceRegister: {
      qdcMp34: {
        title: "Queensland Development Code MP 3.4 — Swimming pool barriers",
        publicationDate: "2012-07-18",
        relationshipNote: "MP 3.4 modifies the referenced AS 1926.1—2007 and AS 1926.2—2007 provisions and prevails to the extent of inconsistency."
      },
      as19261: {
        title: "AS 1926.1—2007 Swimming pool safety — Part 1: Safety barriers for swimming pools",
        edition: "2007 incorporating Amendment No. 1"
      },
      qbccPoolSafety: {
        title: "Queensland Building and Construction Commission pool safety guidance",
        type: "official guidance",
        lastVerified: "2026-08-10"
      }
    },
    // Practical owner-friendly suggestions, separate from the regulatory rule
    // engine. Conditional alternatives only; never imply product approval.
    guidanceSources: [
      "https://www.qld.gov.au/housing/buying-owning-home/pool-safety/tips",
      "https://qbcc.qld.gov.au/home-owner-hub/swimming-pools/inspect-certify-pool",
      "https://qbcc.qld.gov.au/home-owner-hub/swimming-pools/pool-safety-standard/pool-fences",
      "https://qbcc.qld.gov.au/home-owner-hub/swimming-pools/pool-safety-standard/cpr-signs",
      "https://www.qbcc.qld.gov.au/home-owner-hub/swimming-pools/swimming-pool-safety-laws"
    ],
    smartGuidance: {
      "fence-bottom-gap": {
        "title": "Gap underneath the fence",
        "problem": "The bottom clearance is too large. Close the opening and address any other failed opening checks listed below.",
        "why": "A child could pass beneath or through the barrier.",
        "rectificationOptions": [
          "Simple option: use securely installed, permanent paving or concrete beneath the gap, if the finished level will not create a foothold or reduce effective fence height.",
          "Minor installation: ask your inspector whether a securely fixed, suitable treated-timber plinth or rigid gap-infill section would work with this fence. Keep it flush and secure.",
          "Replace missing palings or other damaged parts as needed. For unstable fencing or ground, use a contractor. Loose soil, mulch or loose pavers are not a permanent fix."
        ]
      },
      "fence-apertures": {
        "title": "Openings through the fence are too large",
        "problem": "The recorded mesh or fence openings exceed the applicable requirement.",
        "why": "Openings may allow access or provide a climbing aid.",
        "rectificationOptions": [
          "Minor installation: replace damaged mesh or fit suitable rigid infill that is permanently secured, with no new gaps or footholds.",
          "For timber, replace missing or damaged palings. For mesh, metal or glass, use a compatible barrier component; get professional help if the structure needs alteration."
        ]
      },
      "fence-openings": {
        "title": "Fence openings need attention",
        "problem": "One or more openings in this fence have failed the assessment. Confirm their position and size before choosing a repair.",
        "why": "A child may be able to pass through an excessive opening.",
        "rectificationOptions": [
          "Replace missing or damaged palings, or use suitable securely fixed rigid infill for the identified opening.",
          "If the opening is underneath, consider stable permanent paving or a suitable fixed plinth. Check the finished height, gaps and climbability."
        ]
      },
      "fence-strength": {
        "title": "Loose or unstable fence components",
        "problem": "The recorded strength or fixing checks indicate the fence needs to be made secure.",
        "why": "Movement or failure could create an access opening.",
        "rectificationOptions": [
          "Minor maintenance: check compatible fixings and replace missing or deteriorated fasteners or individual damaged palings where the underlying structure is sound.",
          "Have a fencing contractor repair loose posts, rotted timber, corroded supports, damaged glass or any movement that remains. Recheck all openings and rigidity."
        ]
      },
      "fence-mesh": {
        "title": "Fence mesh needs secure restraint",
        "problem": "The recorded mesh restraint check has failed.",
        "why": "Loose mesh may move and create access openings.",
        "rectificationOptions": [
          "Have suitable top and bottom restraints and secure fixings installed for the mesh system. Replace damaged mesh or supports; recheck openings and stability."
        ]
      },
      "boundary-height": {
        "title": "Boundary fence height is insufficient",
        "problem": "The recorded boundary fence height fails the applicable assessment.",
        "why": "Insufficient effective height or the wrong zone arrangement can enable climbing.",
        "rectificationOptions": [
          "Ask your inspector to confirm the applicable height and non-climbable-zone side for this boundary arrangement.",
          "Have a suitable permanent extension or replacement designed, with adjoining-owner agreement and approvals where required."
        ]
      },
      "boundary-assessment": {
        "title": "Boundary fence needs attention",
        "problem": "The overall boundary barrier assessment failed. Identify the affected condition before selecting a repair.",
        "why": "The boundary fence must prevent access to the pool.",
        "rectificationOptions": [
          "Confirm the specific failed conditions with your inspector. Remove movable climbing aids where applicable; use a suitable qualified contractor for permanent barrier changes."
        ]
      },
      "fence-height": {
        "title": "Effective barrier height is insufficient",
        "problem": "The recorded height is below the applicable limit for this barrier.",
        "why": "A lower effective barrier is easier to climb.",
        "rectificationOptions": [
          "Where a raised garden bed or ground level is the cause, ask whether safely lowering or moving it can restore the required height without creating an opening.",
          "Otherwise arrange a suitably designed, permanent fence extension or replacement; confirm height, climbability, stability and any approvals first."
        ]
      },
      "fixed-foothold": {
        "title": "Climbable ledge, rail or foothold",
        "problem": "A fixed surface or projection has been identified as a potential handhold or foothold. Address each failed feature recorded below, along with the related non-climbable-zone checks.",
        "why": "A child could use the feature to gain height and climb over the barrier.",
        "rectificationOptions": [
          "Minor installation: for a suitable horizontal timber rail, ask about a securely fixed angled timber wedge/fillet (at least 60°) to remove the foothold.",
          "Alternatively, where the identified feature and barrier suit it, securely fit smooth flat polycarbonate shielding or closely spaced vertical palings; avoid ledges, exposed fixing edges or new openings.",
          "If the feature is a step, ledge or raised surface rather than a rail, remove or modify it where safe. Recheck the effective height and complete non-climbable zone."
        ]
      },
      "raised-garden": {
        "title": "Raised garden bed creates climbable access",
        "problem": "A raised garden bed has failed the climbability assessment.",
        "why": "The raised surface may reduce effective barrier height or provide a foothold.",
        "rectificationOptions": [
          "Simple option: move removable planters out of the applicable clear zone.",
          "Where safe, lower or remove the raised garden bed without undermining the fence or creating a gap. Seek professional advice before altering retaining structures."
        ]
      },
      "climbable-vegetation": {
        "title": "Climbable vegetation near the fence",
        "problem": "Vegetation has failed the non-climbable-zone assessment.",
        "why": "Branches or trunks can act as climbing aids.",
        "rectificationOptions": [
          "Simple option: safely prune or remove the identified branches or growth, and keep regrowth out of the applicable clear zone.",
          "Arrange an arborist for large trees or hazardous pruning; negotiate with the adjoining owner for overhanging vegetation."
        ]
      },
      "climbable-object": {
        "title": "Climbable object near the fence",
        "problem": "An object or its distance from the barrier has failed the applicable clearance check.",
        "why": "Objects can help a child climb the barrier.",
        "rectificationOptions": [
          "Simple option: relocate identified furniture, pot plants, bins, BBQs or equipment outside the applicable clear zone and ensure they stay there.",
          "For a fixed object, ask about safe relocation or a suitably designed smooth shield. Check the whole zone after rectification."
        ]
      },
      "climbable-fixture": {
        "title": "Fixed tap, outlet or other fixture creates a foothold",
        "problem": "A fixture assessment has failed within the non-climbable zone.",
        "why": "The fixture may provide a foothold or handhold.",
        "rectificationOptions": [
          "Ask your inspector whether a securely fixed smooth cover can remove the identified climbing aid without creating a new one.",
          "Use a licensed electrician or relevant qualified trade for any electrical or plumbing relocation or modification; do not cover safety-critical equipment."
        ]
      },
      "ncz-assessment": {
        "title": "Non-climbable zone needs attention",
        "problem": "The clear-zone or climbability assessment has failed. Identify and address each failed condition listed below; the checklist alone may not establish the exact cause.",
        "why": "Insufficient clearance or climbable features can allow access over the barrier.",
        "rectificationOptions": [
          "First check for movable items or vegetation that can be safely relocated or trimmed.",
          "For fixed rails, ledges or other features, ask your inspector whether removal, a suitable wedge or smooth shielding is appropriate. Reassess the entire zone."
        ]
      },
      "ncz-layout": {
        "title": "Non-climbable-zone position or intersection",
        "problem": "The applicable zone position, end clearance or intersection arrangement has failed.",
        "why": "An incorrectly arranged clear zone may allow a child to climb around the barrier.",
        "rectificationOptions": [
          "Identify the applicable side and intersection with your inspector before altering the barrier.",
          "Move removable obstacles where appropriate; have a fencing specialist design any permanent intersection or height alteration."
        ]
      },
      "gate-bottom-gap": {
        "title": "Gap underneath the gate",
        "problem": "The clearance below the gate has failed the applicable measurement or assessment.",
        "why": "A child may pass beneath the gate.",
        "rectificationOptions": [
          "Consider secure permanent paving or concrete to reduce the gap, only if the gate still swings freely and the height/NCZ remain compliant.",
          "Have the gate aligned or a suitable panel modified if ground work is unsuitable. Test closing and latching from all required positions."
        ]
      },
      "gate-operation": {
        "title": "Gate operation or hardware needs attention",
        "problem": "One or more gate operation or hardware checks have failed. Address every failed operation listed below.",
        "why": "A gate that stays open or does not secure the latch may allow unsupervised access.",
        "rectificationOptions": [
          "Simple option: remove obstructions; clean and maintain hinges/latch as the manufacturer's instructions allow.",
          "Minor adjustment: adjust suitable self-closing hinges or align the latch/striker as instructed; replace worn parts rather than relying on adjustment.",
          "If the gate sags, binds or has loose posts, arrange repair. Retest automatic closing and secure latching from every required open position, including resting on the latch."
        ]
      },
      "gate-latch-access": {
        "title": "Gate latch location or shielding",
        "problem": "The recorded release-height, reach or shielding arrangement has failed.",
        "why": "A child may be able to release the latch.",
        "rectificationOptions": [
          "Ask your inspector whether a suitable child-resistant replacement latch or compatible shield can rectify the specific failed checks.",
          "Have the release position and shield installed to suit the actual gate. Recheck release height, reach, clearances and reliable closing/latching."
        ]
      },
      "gate-direction": {
        "title": "Gate opens in the wrong direction",
        "problem": "The gate swing-direction assessment has failed.",
        "why": "The gate arrangement may allow unsafe access.",
        "rectificationOptions": [
          "Arrange suitable re-hinging or a replacement gate that opens in the required direction. Confirm the full swing, self-closing, latching, clearances and NCZ."
        ]
      },
      "gate-propped": {
        "title": "Gate can be held open",
        "problem": "The recorded propping or hold-open assessment has failed.",
        "why": "A held-open gate leaves the pool accessible.",
        "rectificationOptions": [
          "Simple option: remove movable props or unauthorised hold-open devices that can safely be removed. For a fixed hold-open mechanism, have the gate repaired and retest automatic closure and latching."
        ]
      },
      "gate-hinges": {
        "title": "Gate hinges create a safety or climbing issue",
        "problem": "The hinge safety or climbability check has failed.",
        "why": "Hinges may provide a foothold or create another hazard.",
        "rectificationOptions": [
          "Ask about compatible non-climbable hinge covers or suitable replacement hinges. Do not impair the movement of the gate; retest closing and latching."
        ]
      },
      "gate-double-leaf": {
        "title": "Double-leaf gate access arrangement",
        "problem": "The double-leaf gate arrangement has failed its assessment.",
        "why": "A second unsecured leaf can create an entry path.",
        "rectificationOptions": [
          "Have a fencing contractor assess permanent securing of one leaf or a suitable permanent centre fixture and independent closing/latching. A drop bolt alone is not the solution."
        ]
      },
      "cpr-sign": {
        "title": "CPR sign needs attention",
        "problem": "The CPR sign is missing or one or more display/content requirements have failed.",
        "why": "Emergency instructions need to be readily available at the pool.",
        "rectificationOptions": [
          "Simple DIY: install or replace with a current Queensland pool CPR sign, at least 300 × 300 mm, durable, legible and weatherproof.",
          "Secure it in a conspicuous position near the pool or barrier; do not introduce climbing points. Check all recorded sign requirements."
        ]
      },
      "window-access": {
        "title": "Window access restriction needs attention",
        "problem": "The recorded window opening restriction, screen or fixing checks have failed.",
        "why": "An opening may allow access to the pool from the building.",
        "rectificationOptions": [
          "Ask about a suitable permanent opening restriction or fixed security screen for this window, not a removable window lock alone.",
          "Use compatible secure fixings and have the opening and any required release/escape arrangements reassessed."
        ]
      },
      "fence-condition": {
        "title": "Damaged or weakened barrier components",
        "problem": "The recorded barrier condition checks indicate damage or deterioration.",
        "why": "Weakened parts may fail or create an opening.",
        "rectificationOptions": [
          "Replace individual damaged palings or compatible fixings if the underlying structure is sound.",
          "Have a contractor assess corrosion, rot, damaged glass, loose posts or other structural damage before making repairs."
        ]
      },
      "surface-hazard": {
        "title": "Sharp or unsafe barrier surface",
        "problem": "The recorded surface or finish assessment has failed.",
        "why": "Sharp or damaged surfaces may cause injury or compromise the barrier.",
        "rectificationOptions": [
          "Replace or safely repair the identified damaged item using compatible materials; use a contractor for glass, structural metalwork or unknown hazardous material. Recheck all barrier requirements."
        ]
      },
      "neighbour-side": {
        "title": "Adjoining property access or climbability",
        "problem": "The neighbour-side access/clearance assessment has failed.",
        "why": "Conditions on the adjoining side could allow access.",
        "rectificationOptions": [
          "Coordinate access and removal of movable climbing aids or vegetation with the neighbour where relevant. For fixed changes, arrange an inspector-reviewed barrier repair; do not alter another property without permission."
        ]
      },
      "pump-climbable": {
        "title": "Pool equipment creates climbable access",
        "problem": "The recorded pump/filter access assessment has failed.",
        "why": "Equipment may provide a foothold.",
        "rectificationOptions": [
          "Have the equipment safely relocated or install an appropriately designed smooth shield if suitable. Keep service access, ventilation and electrical safety intact; use relevant qualified trades."
        ]
      },
      "temporary-barrier": {
        "title": "Temporary or altered barrier needs attention",
        "problem": "The recorded temporary fencing or alteration checks have failed.",
        "why": "An insecure or unauthorised barrier can leave the pool accessible.",
        "rectificationOptions": [
          "Restrict access to the pool and arrange an inspector-reviewed compliant temporary barrier or permanent repair. Confirm required authorisations/notices before work; maintain a compliant barrier during replacement."
        ]
      }
    },
    rules: {
      "fence-effective-height-1200": {
        customerTitle: "Pool barrier height is insufficient",
        customerProblemTemplate: "The effective barrier height at {location} was recorded as {value} mm, which is below the applicable minimum requirement for this barrier arrangement.",
        whyItMatters: "A barrier that is too low may make it easier for a young child to climb over and enter the pool area.",
        requirementSummary: "A pool barrier must provide the applicable effective height and maintain the required non-climbable zone. For a typical barrier, the general minimum effective height is 1200 mm, subject to the Queensland Development Code modifications and any more specific requirement that applies to the barrier type.",
        sources: [
          { document: "AS 1926.1—2007", clause: "2.1" },
          { document: "Queensland Development Code MP 3.4", clause: "Schedule 1 modifications to AS 1926.1, including measurement/NCZ provisions" }
        ],
        possibleRectificationOptions: [
          "Securely increase the effective height of the existing barrier using a permanent barrier extension or appropriately modified/rebuilt barrier.",
          "Where the measured height has been reduced by nearby ground, garden beds or raised surfaces, alter those conditions where appropriate so the required effective height is restored.",
          "Replace the affected barrier section where an extension or alteration cannot achieve a compliant arrangement."
        ],
        possibleItemTypes: [
          "permanent barrier extension system",
          "replacement compliant fence panel or barrier section"
        ],
        optionBasis: "QBCC guidance includes securely increasing fence height and reducing surrounding ground levels where appropriate.",
        cautions: [
          "Do not state that a particular extension product guarantees compliance.",
          "Check the resulting NCZ, openings, strength, rigidity and adjoining barrier intersections after modification.",
          "A local approval may be relevant for some higher fences."
        ],
        evidence: "reference-associated-fence-images"
      },

      "fence-ground-clearance-100": {
        customerTitle: "Gap below the pool barrier is too large",
        customerProblemTemplate: "The opening below the barrier at {location} was recorded as {value} mm, which exceeds the applicable maximum opening.",
        whyItMatters: "An excessive opening below a barrier may allow a young child to pass underneath the fence or gate.",
        requirementSummary: "The opening between the bottom of the barrier and the finished ground level must not exceed 100 mm. The surrounding ground must also remain stable and permanent.",
        sources: [
          { document: "AS 1926.1—2007", clause: "2.4" },
          { document: "Queensland Development Code MP 3.4", clause: "applies subject to Schedule 1 modifications" }
        ],
        possibleRectificationOptions: [
          "Provide secure permanent paving or concrete beneath the affected area to reduce the opening while maintaining the required barrier height and NCZ.",
          "Modify or replace the affected barrier section where a permanent ground solution is unsuitable."
        ],
        possibleItemTypes: [
          "secure paving",
          "concrete footing or permanent hardstand",
          "replacement compliant barrier section"
        ],
        optionBasis: "QBCC guidance identifies secure paving or concrete under a barrier as a possible way to reduce an excessive bottom gap.",
        cautions: [
          "Loose soil, sand, mulch or other easily displaced material should not be presented as a permanent rectification.",
          "Any raised surface added near the fence must be checked to ensure it does not reduce effective height or create a climbing aid."
        ],
        evidence: "reference-associated-fence-or-gate-images"
      },

      "gate-selfclosing": {
        customerTitle: "Pool gate does not self-close correctly",
        customerProblemTemplate: "The gate at {location} did not return to the closed position and operate the latch correctly from the required open positions.",
        whyItMatters: "A gate that can remain open may allow unsupervised access to the pool area by a young child.",
        requirementSummary: "A pool gate must be self-closing and must return to the closed position without manual assistance from the required open positions.",
        sources: [
          { document: "AS 1926.1—2007", clause: "2.5.3" },
          { document: "Queensland Development Code MP 3.4", clause: "Performance Requirement P1(d)" }
        ],
        possibleRectificationOptions: [
          "Adjust the existing hinges or self-closing mechanism so the gate closes reliably from all required positions.",
          "Service the hinge/self-closing mechanism where maintenance is suitable and does not mask worn or defective components.",
          "Replace the self-closing hinge or closing device with a suitable pool-gate self-closing component if the existing device cannot be adjusted to operate reliably.",
          "Repair or realign the gate, posts or latch where misalignment is preventing reliable closing."
        ],
        possibleItemTypes: [
          "pool-gate self-closing hinge set",
          "self-closing gate mechanism",
          "gate alignment/hinge repair components"
        ],
        optionBasis: "QBCC guidance includes adjusting gate hinges, maintaining hinges/latches and repairing or replacing gate components so the gate self-closes and self-latches every time.",
        cautions: [
          "Do not name a particular hinge model as compliant without confirming it is suitable for the actual gate weight, geometry and installation.",
          "After adjustment or replacement, re-check closing and latching from multiple open positions."
        ],
        evidence: "reference-associated-gate-images"
      },

      "gate-selflatching": {
        customerTitle: "Pool gate does not self-latch correctly",
        customerProblemTemplate: "The gate at {location} did not automatically latch and remain securely closed when the gate returned to the closed position.",
        whyItMatters: "If a pool gate does not latch securely, a young child may be able to push or pull the gate open and enter the pool area.",
        requirementSummary: "A pool gate must automatically operate its latching device when it closes and the latch must prevent the gate from reopening until it is manually released. The latch arrangement must also satisfy the applicable child-resistant location and shielding requirements.",
        sources: [
          { document: "AS 1926.1—2007", clause: "2.5.4, including applicable latch location/shielding provisions" },
          { document: "Queensland Development Code MP 3.4", clause: "Performance Requirement P1(d)" }
        ],
        possibleRectificationOptions: [
          "Adjust or realign the existing latch and striker so the gate automatically latches every time it closes.",
          "Repair or replace worn latch components where adjustment alone is not reliable.",
          "Install a suitable child-resistant self-latching pool-gate device where the existing latch cannot be made compliant.",
          "Correct gate sag, hinge movement or post movement where this is causing latch misalignment."
        ],
        possibleItemTypes: [
          "child-resistant self-latching pool-gate latch",
          "latch striker/keeper",
          "gate alignment or hinge repair components"
        ],
        optionBasis: "QBCC guidance includes repairing, replacing or adjusting a gate so it self-closes and self-latches each and every time.",
        cautions: [
          "A replacement latch must still satisfy the applicable release-height, access and shielding requirements for the actual gate construction.",
          "Do not state that a product is compliant merely because it is marketed for pool gates. The installed arrangement must be assessed."
        ],
        evidence: "reference-associated-gate-images"
      },

      "ncz-object-distance-900": {
        customerTitle: "Climbable object is within the non-climbable zone",
        customerProblemTemplate: "A climbable object at {location} was recorded within the required non-climbable zone of the pool barrier.",
        whyItMatters: "Furniture, vegetation, equipment, ledges and similar objects can provide a handhold or foothold that helps a young child climb the barrier.",
        requirementSummary: "The applicable non-climbable zone must be kept free of accessible climbing aids. For an outside NCZ, maintain the required additional clear area outside and extend the NCZ 900 mm beyond fence ends and intersections. Check the applicable inside clearance too.",
        sources: [
          { document: "AS 1926.1—2007", clause: "2.1 and applicable NCZ provisions" },
          { document: "Queensland Development Code MP 3.4", clause: "Schedule 1 modifications 6–11" }
        ],
        possibleRectificationOptions: [
          "Remove or relocate the climbable object so the required NCZ and clear area are maintained.",
          "Secure movable objects so they cannot be moved back into the required clear zone.",
          "Trim or remove climbable vegetation and overhanging branches where they compromise the NCZ.",
          "Where an object cannot reasonably be removed, provide an appropriately designed non-climbable shield if that solution can satisfy all applicable barrier requirements."
        ],
        possibleItemTypes: [
          "secure non-climbable flat shielding material",
          "permanent fixing/restraint for movable object where appropriate"
        ],
        optionBasis: "QBCC guidance identifies removal/relocation of climbable objects and, in suitable cases, securely fixed non-climbable shielding such as flat polycarbonate sheeting.",
        cautions: [
          "A shield must not introduce new footholds, openings, sharp edges or reduce the effective barrier height.",
          "If the NCZ side changes because of barrier height/type, reassess the entire relevant NCZ arrangement rather than applying a generic 900 mm instruction."
        ],
        evidence: "reference-associated-ncz-images"
      }
    }
  };
})();

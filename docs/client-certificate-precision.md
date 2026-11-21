# Client certificate rounding and source precision

For PRJ-CC-12, contract, prior and cumulative quantities and the unit rate accept up to three decimal places. Each line's period value is `(cumulative − prior) × rate`, rounded half up to two decimal places; cumulative value is calculated independently and is not used to subtract the prior certificate again. The gross totals sum the rounded line amounts in integer halalas.

Current deductions, advance recovery, retention and documented invoice VAT accept at most two places. Net period claim subtracts these amounts once and adds the supplied VAT in integer halalas. The form does not derive a tax rate or assert contractual/client acceptance.

An incomplete line, excess source precision or value beyond safe integer halalas clears the affected row and gross derived amounts, with a review finding. Excess precision or unsafe direct money inputs clear the net derived amount. This is limited to the client certificate; other forms retain their existing calculations until separately reviewed.

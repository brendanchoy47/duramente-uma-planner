local p={}
local data = require('模块:支援卡效果数据库内容')
local math = require('math')
local string = require("string")
local table = require("table")
local object = nil
-----------------------------------------------------------------------------
-- Module declaration
-----------------------------------------------------------------------------
local json = {}              -- Public namespace
local json_private = {}     -- Private namespace

-- Public constants
json.EMPTY_ARRAY = {}
json.EMPTY_OBJECT = {}
-- Public functions
-- Private functions
local decode_scanArray
local decode_scanComment
local decode_scanConstant
local decode_scanNumber
local decode_scanObject
local decode_scanString
local decode_scanWhitespace
local encodeString
local isArray
local isEncodable
local escapeList = {
		["\""] = '\\\"',
		['\\'] = '\\\\',
		['/'] = '\\/',
		[''] = '\\b',
		['\f'] = '\\f',
		['\n'] = '\\n',
		['\r'] = '\\r',
		['\t'] = '\\t'
	}

function json_private.encodeString(s)
	local s = tostring(s)
	return s:gsub(".", function(c) return escapeList[c] end)  -- SoniEx2: 5.0 compat
end


function isArray(t)
	-- Next we count all the elements, ensuring that any non-indexed elements are not-encodable
	-- (with the possible exception of 'n')
	if(t == json.EMPTY_ARRAY) then return true, 0 end
	if(t == json.EMPTY_OBJECT) then return false end

	local maxIndex = 0
	for k, v in pairs(t) do
		if(type(k) == 'number' and math.floor(k) == k and 1 <= k) then	-- k,v is an indexed pair
			if(not isEncodable(v)) then return false end	-- All array elements must be encodable
			maxIndex = math.max(maxIndex, k)
		else
			if(k == 'n') then
				if v ~=(t.n or # t) then return false end  -- False if n does not hold the number of elements

			else -- Else of (k=='n')
				if isEncodable(v) then return false end
			end  -- End of (k~='n')
		end  -- End of k,v not an indexed pair
	end   -- End of loop across all pairs
	return true, maxIndex
end

--- Determines whether the given Lua object / table / variable can be JSON encoded. The only
-- types that are JSON encodable are: string, boolean, number, nil, table and json.null.
-- In this implementation, all other types are ignored.
-- @param o The object to examine.
-- @return boolean True if the object should be JSON encoded, false if it should be ignored.
function isEncodable(o)
	local t = type(o)
	return(t == 'string' or t == 'boolean' or t == 'number' or t == 'nil' or t == 'table') or
	(t == 'function' and o == json.null)
end


function json.encode(v)
	-- Handle nil values
	if v == nil then
		return "null"
	end

	local vtype = type(v)

	-- Handle strings
	if vtype == 'string' then
		return "\"" .. json_private.encodeString(v) .. "\"" 	    -- Need to handle encoding in string
	end

	-- Handle booleans
	if vtype == 'number' or vtype == 'boolean' then
		return tostring(v)
	end

	-- Handle tables
	if vtype == 'table' then
		local rval = {}
		-- Consider arrays separately
		local bArray, maxCount = isArray(v)
		if bArray then
			for i = 1, maxCount do
				table.insert(rval, json.encode(v[i]))
			end
		else	-- An object, not an array
			for i, j in pairs(v) do
				if isEncodable(i) and isEncodable(j) then
					table.insert(rval, "\"" .. json_private.encodeString(i) .. '\":' .. json.encode(j))
				end
			end
		end
		if bArray then
			return '[' .. table.concat(rval, ',') .. ']'
		else
			return '{' .. table.concat(rval, ',') .. '}'
		end
	end

	-- Handle null values
	if vtype == 'function' and v == json.null then
		return 'null'
	end

	assert(false, 'encode attempt to encode unsupported type ' .. vtype .. ':' .. tostring(v))
end


p["支援效果json查询"]=function(frame)
	frame:callParserFunction{name='#vardefine',args={'json_support',json.encode(data.support_card_effect_table)}}
	frame:callParserFunction{name='#vardefine',args={'json_unique',json.encode(data.support_card_unique_effect)}}
end

return p
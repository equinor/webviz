import React from "react";

import type { SliderRootProps as SliderRootBaseProps } from "@base-ui/react/slider";
import { Slider as SliderBase } from "@base-ui/react/slider";
import { chain, clamp, isEqual } from "lodash";

import { useElementSize } from "@lib/hooks/useElementSize";
import { resolveClassNames } from "@lib/utils/resolveClassNames";

import { useComponentSize } from "../_shared/contexts/componentSizeContext";
import { withDefaults } from "../_shared/utils/defaultProps";
import { SELECTABLE_SIZES_CLASSNAMES, type SelectableSize } from "../_shared/utils/size";
import { resolveWrapperProps, type ComponentWrapperProps } from "../_shared/utils/wrapperProps";
import { Button } from "../Button";

import { LimitLockSwitch } from "./_components/limitLockSwitch";
import { Marker, type MarkerVariant } from "./_components/marker";
import { MarkerLabel, type MarkerLabelProps } from "./_components/markerLabel";
import { SliderLockGutter } from "./_components/sliderLockGutter";
import { Thumb } from "./_components/thumb";
import { INDICATOR_CLASS_NAME, TRACK_CLASS_NAME, TRACK_HEIGHT_CLASS_NAMES } from "./_constants";
import { useLockedValueUpdate, useLockState, useUnlockOnValueChange } from "./_hooks";
import {
    anyThumbValueOutOfBounds,
    getMarkerPercentage,
    getNearestThumbIndex,
    getSnappedValue,
    isDualSliderValue,
} from "./_utils";
import type { SliderChangeEventDetails, SnapTarget } from "./types";

export type SliderProps<TValue extends number | readonly number[] = number | readonly number[]> = ComponentWrapperProps<
    // ! Orientation would require a lot of extra checks, and we currently
    // ! are not using vertical sliders anywhere, so we disable it for now
    Omit<SliderRootBaseProps<TValue>, "orientation">
> & {
    /**
     * Shows a button and gutter tracks for locking value to min and/or max values
     *
     *
     * - `"both"` or `true` - show locks for both min and max
     * - `"min"` - show lock for min value only
     * - `"max"` - show lock for max value only
     * - `"none"` - don't show any locks
     *
     * @default "none"
     */
    showRangeLocks?: "both" | "min" | "max" | "none" | true;
    /**
     * Controls whether the min value is locked
     */
    minLocked?: boolean;

    /**
     * Controls whether the max value is locked
     */
    maxLocked?: boolean;

    /**
     * Default min lock state when not controlled
     * @default false
     */
    defaultMinLocked?: boolean;

    /**
     * Default max lock state when not controlled
     * @default false
     */
    defaultMaxLocked?: boolean;

    /**
     * Callback when min lock state changes
     */
    onMinLockedChange?: (locked: boolean) => void;

    /**
     * Callback when max lock state changes
     */
    onMaxLockedChange?: (locked: boolean) => void;

    /**
     * Displays a label over the thumbs showing their current value
     * - `"auto"` - show the label on hover or when the thumb is focused
     * - `"off"` - disable the labels entirely
     *
     * @default "auto"`
     */
    valueLabelDisplay?: "auto" | "off";
    // TODO: Reintroduce "always" options -- original approach had notable positioning issues

    /**
     * Decides which side of the thumbs the value label should be positioned
     */
    valueLabelSide?: "top" | "bottom";

    /**
     * Aria label for the thumbs. Can be a single string, which will be used for both thumbs, or an array of strings to provide separate labels for each thumb (in the case of a range slider).
     */
    thumbAriaLabel?: string | string[];

    /**
     * Inverts the track/indicator colors
     */
    inverted?: boolean;

    /** Component size. The size will affect the slider controller area; this means the slider height will generally match other library components, but if also showing markers, the total height will be bigger than other components */
    size?: SelectableSize;

    /** Hides the slider indicator */
    noIndicator?: boolean;

    /** Additional slider values to show a mark at. The slider will *always* show markers at the ends. @default [] */
    markers?: number[];

    /** Snaps the allowed slider values to the values defined in markers (including min/max). @default false */
    snapToMarkers?: boolean;

    /**
     * Display the value of each marker below them.
     * A function can be provided for further customization. Returning an empty node (null, false, etc) or an empty string will fully remove the label */
    markerLabels?: boolean | MarkerLabelProps["labelFormat"];

    /**
     * Formats the value displayed by the thumbs value tooltip.
     * @param value The current value of the thumb.
     * @param thumbIndex The index of the thumb (0 for the first thumb, 1 for the second thumb in a range slider).
     * @returns The content to display in the value label tooltip. Can be a string or any React node.
     */
    valueLabelFormat?: (value: number, thumbIndex: number) => React.ReactNode;

    /**
     * See `Slider.Root.onValueChange`
     *
     * Event is extended to include lock-toggles as an event-reason
     */
    onValueChange?: (
        value: TValue extends number ? number : readonly number[],
        eventDetails: SliderChangeEventDetails,
    ) => void;

    /**
     * See `Slider.Root.onValueCommit`
     *
     * Event is extended to include lock-toggles as an event-reason
     */
    onValueCommitted?: (
        value: TValue extends number ? number : readonly number[],
        eventDetails: SliderChangeEventDetails,
    ) => void;
};
const DEFAULT_PROPS = {
    min: 0,
    max: 100,
    defaultValue: 0,
    showRangeLocks: "none" as NonNullable<SliderProps["showRangeLocks"]>,
    valueLabelDisplay: "auto" as NonNullable<SliderProps["valueLabelDisplay"]>,
    markers: [] as number[],
    snapToMarkers: false as boolean,
    thumbCollisionBehavior: "push" as NonNullable<SliderProps["thumbCollisionBehavior"]>,
} satisfies Partial<SliderProps>;

type InternalOnChangeCallback = (value: number | number[], eventDetails: SliderChangeEventDetails) => void;

export const Slider = React.forwardRef<HTMLDivElement, SliderProps<number | number[]>>(function Slider(
    // ! Note: To simplify internal logic, we always type the slider props as number | number[] using some direct
    // ! casting. Externally, slider users will see the change event's with the same type as the provided values
    props: SliderProps<number | number[]>,
    ref,
): React.ReactNode {
    const defaultedProps = withDefaults(props, DEFAULT_PROPS);

    const onValueChange = props.onValueChange as InternalOnChangeCallback;
    const onValueCommitted = props.onValueCommitted as InternalOnChangeCallback;

    const baseProps = resolveWrapperProps(
        defaultedProps,
        "showRangeLocks",
        "valueLabelDisplay",
        "thumbAriaLabel",
        "valueLabelFormat",
        "valueLabelSide",
        "inverted",
        "noIndicator",
        "size",
        "markers",
        "markerLabels",
        "snapToMarkers",
        "minLocked",
        "maxLocked",
        "defaultMinLocked",
        "defaultMaxLocked",
        "onMinLockedChange",
        "onMaxLockedChange",
        "onValueChange",
        "onValueCommitted",
    );

    const componentSize = useComponentSize(props);

    if (defaultedProps.min > defaultedProps.max) throw new Error("Slider min cannot be greater than max");

    // eslint-disable-next-line @eslint-react/naming-convention-ref-name
    const inputRefs = [React.useRef<HTMLInputElement | null>(null), React.useRef<HTMLInputElement | null>(null)];

    const wrapperRef = React.useRef<HTMLDivElement>(null);
    const minGutterDotRef = React.useRef<HTMLDivElement | null>(null);
    const maxGutterDotRef = React.useRef<HTMLDivElement | null>(null);
    const controllerRef = React.useRef<HTMLDivElement | null>(null);
    const trackRef = React.useRef<HTMLDivElement | null>(null);

    React.useImperativeHandle(ref, () => controllerRef.current as HTMLDivElement);

    const [internalValue, setInternalValue] = React.useState(defaultedProps.value ?? defaultedProps.defaultValue);

    const [isHovered, setIsHovered] = React.useState(false);
    const [isFocused, setIsFocused] = React.useState(false);
    const [isDragging, setIsDragging] = React.useState(false);

    const showMinLock = [true, "both", "min"].includes(defaultedProps.showRangeLocks);
    const showMaxLock = [true, "both", "max"].includes(defaultedProps.showRangeLocks);

    const minAndMaxAreEqual = defaultedProps.min === defaultedProps.max;

    const markerLabelFormatFunc =
        typeof defaultedProps.markerLabels === "function" ? defaultedProps.markerLabels : undefined;
    const allMarkers = React.useMemo(() => {
        if (minAndMaxAreEqual) return [defaultedProps.min];
        return chain([defaultedProps.min, ...defaultedProps.markers, defaultedProps.max])
            .sortBy()
            .sortedUniq()
            .value();
    }, [defaultedProps.markers, defaultedProps.max, defaultedProps.min, minAndMaxAreEqual]);

    // Prioritize the controlled value if possible
    const activeValue = props.value ?? internalValue;
    const isDualSlider = Array.isArray(activeValue);

    const { minLocked, maxLocked, setMinLocked, setMaxLocked } = useLockState({
        isDualSlider,
        showMinLock,
        showMaxLock,
        minLocked: props.minLocked,
        maxLocked: props.maxLocked,
        defaultMinLocked: props.defaultMinLocked,
        defaultMaxLocked: props.defaultMaxLocked,
        onMinLockedChange: props.onMinLockedChange,
        onMaxLockedChange: props.onMaxLockedChange,
    });

    const wrapperSize = useElementSize(wrapperRef);
    const controllerSize = useElementSize(controllerRef);

    const thumbSize = React.useMemo(() => ({ small: 6, default: 8, large: 10 })[componentSize], [componentSize]);
    const markSize = React.useMemo(() => ({ small: 4, default: 6, large: 8 })[componentSize], [componentSize]);

    if (props.value !== undefined && props.value !== internalValue) {
        setInternalValue(props.value);
    }

    const getThumbAriaLabelFunc = React.useCallback(
        function getThumbAriaLabelFunc(index: number) {
            if (!defaultedProps.thumbAriaLabel) return "";
            if (!Array.isArray(defaultedProps.thumbAriaLabel)) return defaultedProps.thumbAriaLabel;
            return defaultedProps.thumbAriaLabel[index];
        },
        [defaultedProps.thumbAriaLabel],
    );

    // We generally want to use the dots, but if there's not
    // enough room, we use simple ticks as a fall-back
    const activeMarkerVariant = React.useMemo<MarkerVariant>(() => {
        if (allMarkers.length * (markSize + 4) < controllerSize.width) {
            return "dot";
        } else if (allMarkers.length * 3 < controllerSize.width) {
            return "tick";
        }
        return "none";
    }, [allMarkers.length, controllerSize.width, markSize]);

    // To preserve built-in base-ui defaults, we only pass a function to the thumbs if any thumb-labels were configured
    const getThumbAriaLabel = defaultedProps.thumbAriaLabel ? getThumbAriaLabelFunc : undefined;

    const updateValue = React.useCallback(
        function updateValue(newValue: number | number[], eventDetails: SliderChangeEventDetails, commit?: boolean) {
            setInternalValue(newValue);

            onValueChange?.(newValue, eventDetails);
            if (commit) onValueCommitted?.(newValue, eventDetails);
        },
        [onValueChange, onValueCommitted],
    );

    useLockedValueUpdate({
        value: activeValue,
        min: defaultedProps.min,
        max: defaultedProps.max,
        minLocked,
        maxLocked,
        onValueChange: updateValue,
    });

    useUnlockOnValueChange({
        value: activeValue,
        min: defaultedProps.min,
        max: defaultedProps.max,
        minLocked,
        maxLocked,
        setMinLocked,
        setMaxLocked,
    });

    function onValueChangeInternal(newValue: number | number[], eventDetails: SliderBase.Root.ChangeEventDetails) {
        const thumbValue = isDualSliderValue(newValue) ? newValue[eventDetails.activeThumbIndex] : newValue;
        const prevThumbValue = isDualSliderValue(activeValue)
            ? activeValue[eventDetails.activeThumbIndex]
            : activeValue;

        if (isDualSliderValue(newValue)) {
            if (eventDetails.activeThumbIndex === 0 && thumbValue > defaultedProps.min) {
                setMinLocked(false);
            } else if (eventDetails.activeThumbIndex === 1 && thumbValue < defaultedProps.max) {
                setMaxLocked(false);
            }
        } else {
            if (thumbValue > defaultedProps.min) {
                setMinLocked(false);
            }
            if (thumbValue < defaultedProps.max) {
                setMaxLocked(false);
            }
        }

        if (defaultedProps.snapToMarkers && !allMarkers.includes(thumbValue)) {
            let snapTarget: SnapTarget = "nearest";

            // For keyboard movement, we should always go a new marker marker
            if (eventDetails.reason === "keyboard") {
                snapTarget = prevThumbValue - thumbValue < 0 ? "next" : "prev";
            }

            const snappedValue = getSnappedValue(allMarkers, newValue, snapTarget);

            // Only apply the snapped value if necessary
            if (!isEqual(snappedValue, activeValue)) {
                updateValue(snappedValue, eventDetails);
            }
        } else {
            updateValue(newValue, eventDetails);
        }
    }

    const showThumbValueLabels = defaultedProps.valueLabelDisplay === "auto" && (isHovered || isFocused);
    const hasOutOfBoundsThumb = anyThumbValueOutOfBounds(activeValue, defaultedProps.min, defaultedProps.max);

    return (
        <SliderBase.Root
            {...baseProps}
            className={resolveClassNames(baseProps.className, "px-2xs relative grid items-center")}
            // ! A slider with equal min/max is unusable, so we disable it
            disabled={minAndMaxAreEqual || baseProps.disabled}
            ref={wrapperRef}
            value={activeValue}
            onValueChange={onValueChangeInternal}
            style={
                {
                    gridTemplateColumns: `
                        ${showMinLock ? "auto var(--lock-gutter-size) " : ""}
                        1fr
                        ${showMaxLock ? " var(--lock-gutter-size) auto" : ""}
                    `,
                    "--lock-gutter-size": `${clamp(wrapperSize.width * 0.1, 20, 40)}px`,

                    // Couldn't find any EDS variable for these sizes; these pixels sizes are used in the design doc
                    "--thumb-size": `${thumbSize}px`,
                    "--mark-size": `${markSize}px`,

                    // Needed to avoid some jumpiness in some cases
                    "--mark-thumb-diff": "calc(var(--thumb-size) - var(--mark-size))",
                    ...baseProps.style,
                } as React.CSSProperties
            }
            render={(rootProps, state) => (
                <div {...rootProps}>
                    {/* When min and max are equal, Base-UI forcibly hides the thumbs. Some modules (e.g. date sliders) might have equal ranges, but still need the option to fix the out-of-range values. */}
                    {!props.disabled && minAndMaxAreEqual && hasOutOfBoundsThumb && (
                        <div className="z-overlay bg-surface/10 outline-danger-subtle text-danger-subtle gap-xs absolute inset-0 flex items-center justify-center rounded outline-2 backdrop-blur-xs">
                            <span>Slider value is out of bounds.</span>
                            <Button
                                size="small"
                                tone="accent"
                                onClick={() => {
                                    const fixedValue = isDualSlider
                                        ? [defaultedProps.min, defaultedProps.min]
                                        : defaultedProps.min;

                                    updateValue(fixedValue, { reason: "marker-clicked" }, true);
                                }}
                            >
                                Fix
                            </Button>
                        </div>
                    )}

                    {showMinLock && (
                        <LimitLockSwitch
                            layoutClassName="mr-2xs"
                            size={componentSize}
                            disabled={state.disabled}
                            isLocked={minLocked}
                            onSetLocked={setMinLocked}
                        />
                    )}

                    <SliderBase.Control
                        ref={controllerRef}
                        className={resolveClassNames(
                            "group/slider-comp py-xs flex w-full cursor-pointer touch-none items-center select-none data-disabled:cursor-not-allowed",
                            SELECTABLE_SIZES_CLASSNAMES[componentSize],
                            {
                                "pl-(--lock-gutter-size)": showMinLock,
                                "pr-(--lock-gutter-size)": showMaxLock,
                            },
                        )}
                        style={{ gridColumnEnd: `span ${1 + Number(showMinLock) + Number(showMaxLock)}` }}
                        onMouseEnter={() => setIsHovered(true)}
                        onMouseLeave={() => setIsHovered(false)}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        // If the slider is being dragged, we want to check if we should lock to min or max based on the pointer position
                        onPointerDown={(evt) => {
                            if (state.disabled) return;

                            evt.currentTarget.setPointerCapture(evt.pointerId);
                            setIsDragging(true);
                        }}
                        onPointerUpCapture={(evt) => {
                            evt.currentTarget.releasePointerCapture(evt.pointerId);
                            setIsDragging(false);
                        }}
                        onPointerMove={(evt) => {
                            if (!isDragging) return;

                            if (showMinLock && minGutterDotRef.current && !minLocked) {
                                const rect = minGutterDotRef.current.getBoundingClientRect();
                                setMinLocked(evt.pageX <= rect.x + rect.width / 2);
                            }
                            if (showMaxLock && maxGutterDotRef.current && !maxLocked) {
                                const rect = maxGutterDotRef.current.getBoundingClientRect();
                                setMaxLocked(evt.pageX >= rect.x + rect.width / 2);
                            }
                        }}
                    >
                        {showMinLock && (
                            <SliderLockGutter
                                ref={minGutterDotRef}
                                locked={minLocked}
                                size={componentSize}
                                hovered={isHovered}
                                placement="start"
                                inverse={isDualSlider !== !props.inverted}
                                sliderState={state}
                                onSetLocked={setMinLocked}
                            />
                        )}

                        <SliderBase.Track
                            ref={trackRef}
                            className={resolveClassNames("w-full rounded-lg", TRACK_HEIGHT_CLASS_NAMES[componentSize], {
                                [INDICATOR_CLASS_NAME]: props.inverted,
                                [TRACK_CLASS_NAME]: !props.inverted,
                            })}
                        >
                            {!props.noIndicator && (
                                <SliderBase.Indicator
                                    className={resolveClassNames("rounded-lg", {
                                        [TRACK_CLASS_NAME]: props.inverted,
                                        [INDICATOR_CLASS_NAME]: !props.inverted,
                                    })}
                                />
                            )}

                            <Thumb
                                labelBoundaryRef={trackRef}
                                index={0}
                                size={componentSize}
                                showValue={showThumbValueLabels}
                                sliderValue={activeValue}
                                inputRefs={inputRefs}
                                disabled={state.disabled}
                                min={defaultedProps.min}
                                max={defaultedProps.max}
                                lockedToMin={minLocked}
                                lockedToMax={!isDualSlider && maxLocked}
                                labelSide={props.valueLabelSide}
                                valueLabelFormat={defaultedProps.valueLabelFormat}
                                getAriaLabel={getThumbAriaLabel}
                                onSetMinLocked={setMinLocked}
                                onSetMaxLocked={setMaxLocked}
                            />

                            <Thumb
                                labelBoundaryRef={trackRef}
                                index={1}
                                size={componentSize}
                                showValue={showThumbValueLabels}
                                sliderValue={activeValue}
                                inputRefs={inputRefs}
                                disabled={state.disabled}
                                min={defaultedProps.min}
                                max={defaultedProps.max}
                                // ! This can never be locked to min, since it's either hidden or the rightmost thumb
                                lockedToMin={false}
                                lockedToMax={maxLocked}
                                valueLabelFormat={defaultedProps.valueLabelFormat}
                                labelSide={props.valueLabelSide}
                                getAriaLabel={getThumbAriaLabel}
                                onSetMinLocked={setMinLocked}
                                onSetMaxLocked={setMaxLocked}
                            />

                            {allMarkers.map((v, i) => (
                                <Marker
                                    key={v} // value should be unique
                                    // We always keep the min and max markers as dots
                                    variant={i !== 0 && i !== allMarkers.length - 1 ? activeMarkerVariant : "dot"}
                                    leftPosPercent={getMarkerPercentage(v, defaultedProps.min, defaultedProps.max)}
                                />
                            ))}
                            {minAndMaxAreEqual && <Marker variant="dot" leftPosPercent={100} />}
                        </SliderBase.Track>

                        {showMaxLock && (
                            <SliderLockGutter
                                ref={maxGutterDotRef}
                                hovered={isHovered}
                                inverse={!!props.inverted}
                                size={componentSize}
                                locked={maxLocked}
                                placement="end"
                                sliderState={state}
                                onSetLocked={setMaxLocked}
                            />
                        )}
                    </SliderBase.Control>

                    {showMaxLock && (
                        <LimitLockSwitch
                            layoutClassName="ml-2xs"
                            size={componentSize}
                            disabled={state.disabled}
                            isLocked={maxLocked}
                            onSetLocked={setMaxLocked}
                        />
                    )}

                    {/* Row 2, for marker labels */}
                    {defaultedProps.markerLabels && (
                        <div
                            className={resolveClassNames("grid", {
                                "-mt-2xs": componentSize === "small",
                                "-mt-xs": componentSize === "default",
                                "-mt-sm": componentSize === "large",
                            })}
                            style={{ gridColumnStart: showMinLock ? 3 : 1 }}
                        >
                            {allMarkers.map((v, i) => (
                                <MarkerLabel
                                    key={v} // Value should be unique
                                    leftPosPercent={getMarkerPercentage(v, defaultedProps.min, defaultedProps.max)}
                                    value={v}
                                    index={i}
                                    size={componentSize}
                                    numMarkers={allMarkers.length}
                                    disabled={state.disabled}
                                    labelFormat={markerLabelFormatFunc}
                                    onClick={(v) => {
                                        if (!isDualSliderValue(activeValue)) {
                                            updateValue(v, { reason: "marker-clicked" }, true);
                                            inputRefs[0].current?.focus();
                                        } else {
                                            const nearestThumbIndex = getNearestThumbIndex(activeValue, v);

                                            const newValue = [...activeValue];
                                            newValue[nearestThumbIndex] = v;

                                            updateValue(newValue, { reason: "marker-clicked" }, true);
                                            inputRefs[nearestThumbIndex].current?.focus();
                                        }
                                    }}
                                />
                            ))}
                            {minAndMaxAreEqual && (
                                <MarkerLabel
                                    value={defaultedProps.min}
                                    size={componentSize}
                                    leftPosPercent={100}
                                    disabled={state.disabled}
                                    index={1}
                                    numMarkers={2}
                                    // Usually, equal min-max is due to discrete sliders with a single option; we call the formatter with the first option to avoid index-out-of-range issues
                                    labelFormat={markerLabelFormatFunc ? (v) => markerLabelFormatFunc(v, 0) : undefined}
                                    onClick={() => {}}
                                />
                            )}
                        </div>
                    )}
                </div>
            )}
        />
    );
}) as <Value extends number | readonly number[] = number | readonly number[]>(
    props: SliderProps<Value> & React.RefAttributes<HTMLDivElement>,
) => React.ReactNode;
